// BR-50 (tightened 2026-12-09): no email ever contains patient details.
// The clinic's booking email says only that a request arrived, with a Studio link;
// Ops emails carry the clinic name and the action only.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { freshStore, approvedClinic, publishable, bookingBody, cookieFor, inspectStore } from "./helpers";
import { takeBooking } from "@/lib/booking";
import { notifyOps } from "@/lib/notify";
import * as studio from "@/lib/studio";
import { withClinic } from "@/lib/auth/clinic-scope";
import { render, checkEmailData, TEMPLATES } from "@/lib/email/templates";
import { POST as resetPost } from "@/app/api/studio/reset/route";
import { smtpSettings } from "@/lib/email/smtp";

freshStore();

const PATIENT = { name: "Zebulon Quint", phone: "98765 43210" };
// Every way the patient's details could show up in an email.
const LEAKS = [/zebulon/i, /quint/i, /9876543210/, /98765\s*43210/, /\+91\s*9876/, /tooth ache/i, /6\s*pm tomorrow/i];

async function everyEmailBody() {
  const { outbox } = await inspectStore();
  // What was stored is exactly what each email is built from, so rendering it
  // shows every word that left Radana (the only private value is a password link).
  return outbox.map((e) => {
    const { subject, text } = render(String(e.template), e.data as Record<string, string>);
    return { template: String(e.template), body: `${subject}\n${text}` };
  });
}

describe("emails never contain patient details (BR-50)", () => {
  beforeAll(() => { process.env.OPS_EMAIL = "ops@radana.in"; });
  afterAll(() => { delete process.env.OPS_EMAIL; });

  it("no email body sent anywhere in the main flows contains a patient name or phone", async () => {
    const { tenant, login } = await approvedClinic("Mail Dental");
    const live = await publishable(tenant);
    expect((await takeBooking(live, bookingBody({ ...PATIENT, message: "tooth ache", preferredTime: "6 pm tomorrow" }), "1.2.3.4")).ok).toBe(true);
    await notifyOps("ops_onboarding_submitted", { clinic: "Mail Dental" });
    const ctx = await withClinic(await cookieFor(login.id, tenant.id));
    await studio.submitSite(ctx);
    await resetPost(new Request("http://localhost/api/studio/reset", { method: "POST", body: JSON.stringify({ email: login.email }) }));

    const sent = await everyEmailBody();
    expect(sent.map((s) => s.template).sort()).toEqual(["booking_new", "ops_onboarding_submitted", "ops_site_submitted", "studio_reset"]);
    for (const { template, body } of sent) for (const leak of LEAKS) expect(body, `${template} leaks ${leak}`).not.toMatch(leak);
  });

  it("the clinic's booking email says only that a request arrived, with the Studio link", async () => {
    const { tenant } = await approvedClinic("Link Dental");
    await takeBooking(await publishable(tenant), bookingBody(PATIENT), "1.2.3.5");
    const [mail] = (await everyEmailBody()).filter((s) => s.template === "booking_new");
    expect(mail.body).toBe("New booking request\nNew booking request, open Studio to view:\n\nhttps://radana.in/studio/site?tab=requests");
  });

  it("Ops emails carry the clinic name and the action only", () => {
    const a = render("ops_onboarding_submitted", { clinic: "Smile Care" });
    const b = render("ops_site_submitted", { clinic: "Smile Care" });
    expect(`${a.subject}\n${a.text}`).toBe("Smile Care: onboarding submitted\nSmile Care submitted onboarding for review.");
    expect(`${b.subject}\n${b.text}`).toBe("Smile Care: website changes submitted\nSmile Care submitted website changes for review.");
  });

  it("every store refuses an email carrying any field beyond its allowed list", () => {
    expect(() => checkEmailData("booking_new", { studioLink: "x", name: "Zebulon" })).toThrow(/can't carry: name/);
    expect(() => checkEmailData("booking_new", { studioLink: "x" }, { phone: "9876543210" })).toThrow(/private data/);
    expect(() => checkEmailData("ops_site_submitted", { clinic: "A", clinicId: "cln_1" })).toThrow(/can't carry: clinicId/);
    expect(() => checkEmailData("studio_reset", {}, { link: "https://x", phone: "1" })).toThrow(/private data/);
    expect(() => checkEmailData("nope", {})).toThrow(/Unknown/);
    // No template has a slot that could hold a patient's details.
    for (const t of Object.values(TEMPLATES)) for (const k of t.keys) expect(k).not.toMatch(/name|phone|patient|message|need|time/i);
  });
});

describe("ZeptoMail SMTP settings", () => {
  it("port 465 uses SSL, 587 must upgrade to TLS, and nothing set means not sending", () => {
    const base = { SMTP_HOST: "smtp.zeptomail.in", SMTP_USER: "emailapikey", SMTP_PASS: "x" };
    expect(smtpSettings({ ...base, SMTP_PORT: "465" })).toMatchObject({ host: "smtp.zeptomail.in", port: 465, secure: true, auth: { user: "emailapikey" } });
    expect(smtpSettings({ ...base, SMTP_PORT: "587" })).toMatchObject({ port: 587, secure: false, requireTLS: true });
    expect(smtpSettings({ ...base })).toMatchObject({ port: 465, secure: true });
    expect(smtpSettings({})).toBeNull();
  });
});

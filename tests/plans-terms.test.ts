// Pricing v2 plans and terms accepted at sign-up / in Studio.
import { describe, it, expect } from "vitest";
import { freshStore, approvedClinic, cookieFor } from "./helpers";
import { store } from "@/lib/store";
import * as admin from "@/lib/admin";
import { withClinic } from "@/lib/auth/clinic-scope";
import { POST as start } from "@/app/api/onboarding/start/route";
import { PATCH as save } from "@/app/api/onboarding/[key]/route";
import { POST as submit } from "@/app/api/onboarding/[key]/submit/route";
import { PLANS, SOLD_PLANS } from "@/lib/plans";
import { chairLimit } from "@/lib/clinic/settings";
import { AI_NOTES_PER_MONTH } from "@/lib/clinic/ai-notes";
import { TERMS_VERSION, needsTerms, acceptInStudio } from "@/lib/terms";
import * as staff from "@/lib/clinic/staff";
import { setPasswordWithLink } from "@/lib/auth/studio";

freshStore();
const json = (body: unknown) => new Request("http://localhost/x", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

describe("plans v3", () => {
  it("sells Basic, Pro and Advanced at the agreed prices, with chair and AI-note limits", () => {
    expect(SOLD_PLANS).toEqual(["website", "clinic", "clinic_pro"]);
    expect([PLANS.website.priceInr, PLANS.clinic.priceInr, PLANS.clinic_pro.priceInr]).toEqual([2999, 5999, 9999]);
    expect([PLANS.website.label, PLANS.clinic.label, PLANS.clinic_pro.label]).toEqual(["Basic", "Pro", "Advanced"]);
    expect([AI_NOTES_PER_MONTH("clinic"), AI_NOTES_PER_MONTH("clinic_pro"), AI_NOTES_PER_MONTH("core")]).toEqual([0, 150, 200]);
  });
  it("Clinic plans switch the clinic software on; chairs follow the plan", async () => {
    const { tenant } = await approvedClinic("Plan Dental");
    const t = await admin.savePlan(tenant.id, "clinic", "none", { website: true, tool: false, voice: false });
    expect(t.modules.tool).toBe(true);
    expect(chairLimit(t)).toBe(3);
    expect(chairLimit(await admin.savePlan(tenant.id, "clinic_pro", "none", t.modules))).toBe(Infinity);
  });
});

describe("terms at sign-up", () => {
  it("onboarding can't be submitted without accepting; acceptance is recorded with the version", async () => {
    const r = await (await start(json({ plan: "clinic_pro" }))).json();
    const key = r.key ?? r.onboardingKey ?? new URL(r.url ?? "http://x/onboard/" + r.link, "http://x").pathname.split("/").pop();
    const params = { params: { key } };
    await save(new Request("http://localhost/x", { method: "PATCH", body: JSON.stringify({ registeredName: "Terms Dental Pvt Ltd", brandName: "Terms Dental", contactNumber: "9845012345", email: "owner@terms.in", location: "HSR Layout, Bengaluru", mapsLink: "https://maps.app.goo.gl/abc123", plan: "clinic_pro" }) }), params);
    const refused = await submit(json({}), params);
    expect(refused.status).toBe(422);
    expect((await refused.json()).error).toMatch(/accept the Terms/);
    const ok = await submit(json({ acceptTerms: true }), params);
    expect(ok.status).toBe(200);
    const t = (await store.listTenants()).find((x) => x.brandName === "Terms Dental")!;
    expect([t.plan, t.status, t.terms.version, t.terms.acceptedBy]).toEqual(["clinic_pro", "pending_review", TERMS_VERSION, "owner@terms.in"]);
    expect(needsTerms(t)).toBe(false);
  });

  it("Ops-added clinics: only the owner accepts in Studio", async () => {
    const { tenant, login } = await approvedClinic("Ops Added Dental");
    await admin.savePlan(tenant.id, "clinic", "none", tenant.modules);
    const owner = await withClinic(await cookieFor(login.id, tenant.id));
    expect(needsTerms(owner.tenant)).toBe(true);
    const inv = await staff.inviteStaff(owner, { email: "desk@opsadded.in", name: "Desk", role: "reception" });
    await setPasswordWithLink(inv.link!.split("#")[1], "correct horse battery");
    const rec = await withClinic(await cookieFor(inv.loginId, tenant.id));
    await expect(acceptInStudio(rec)).rejects.toThrow(/Only the clinic owner/);
    await acceptInStudio(owner);
    expect(needsTerms((await store.getTenant(tenant.id))!)).toBe(false);
  });
});

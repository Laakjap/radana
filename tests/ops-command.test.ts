// Ops command centre, clinic billing, the Ops assistant and the morning digest.
import { describe, it, expect, afterEach } from "vitest";
import { freshStore, approvedClinic } from "./helpers";
import { store } from "@/lib/store";
import * as admin from "@/lib/admin";
import { recordPayment, grantFreeMonths, getBilling, billState, addMonths, reminderLink, setBillingTerms } from "@/lib/ops/billing";
import { businessSummary } from "@/lib/ops/metrics";
import { chat, confirmProposal, setAssistantModel, listChangeRequests, type ModelFn, type ToolUse, type TextBlock } from "@/lib/ops/assistant";
import { digestText, sendDigest } from "@/lib/ops/digest";
import { ensureDemo } from "@/lib/demo-mode";

freshStore();
afterEach(() => setAssistantModel(null));

const NOW = new Date("2026-12-15T06:00:00Z");

describe("clinic billing", () => {
  it("adds months from the paid-until date, or from today once lapsed", () => {
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonths("2026-12-15", 1)).toBe("2027-01-15");
  });

  it("records payments, free months and special prices, and logs each one", async () => {
    const { tenant } = await approvedClinic("Bill Dental");
    expect(billState(tenant, await getBilling(tenant.id), NOW)).toBe("not_started");
    let b = await recordPayment(tenant, { amountInr: 3539, months: 1, method: "upi", ref: "UPI123" }, NOW);
    expect(b.paidUntil).toBe("2027-01-14");
    expect(billState(tenant, b, NOW)).toBe("paid");
    b = await grantFreeMonths(tenant, 2, "Pilot clinic", NOW);
    expect(b.paidUntil).toBe("2027-03-14"); // continues from the day after
    expect(billState(tenant, b, new Date("2027-03-10T00:00:00Z"))).toBe("due_soon");
    expect(billState(tenant, b, new Date("2027-03-20T00:00:00Z"))).toBe("overdue");
    // Paying late continues from the last paid day: no free days.
    b = await recordPayment(tenant, { amountInr: 3539, months: 1, method: "upi" }, new Date("2027-03-20T00:00:00Z"));
    expect(b.paidUntil).toBe("2027-04-14");
    await expect(recordPayment(tenant, { amountInr: 0, months: 1, method: "upi" }, NOW)).rejects.toThrow(/free months/);
    await expect(recordPayment(tenant, { amountInr: 100, months: 40, method: "upi" }, NOW)).rejects.toThrow(/Months/);
    await setBillingTerms(tenant, { priceInr: "2500", setupFeePaid: true });
    expect((await getBilling(tenant.id)).priceInr).toBe(2500);
    const log = (await store.listAudit({ tenantId: tenant.id })).map((a) => a.action).join("\n");
    expect(log).toMatch(/subscription payment ₹3,539 \(upi\)/);
    expect(log).toMatch(/2 free month/);
    expect(reminderLink(tenant, await getBilling(tenant.id), NOW)).toMatch(/^https:\/\/wa\.me\/91\d{10}\?text=/);
  });
});

describe("command centre", () => {
  it("counts MRR from paying clinics only, leaves the demo out, and lists what needs attention", async () => {
    const pro = await approvedClinic("Pro Smiles");
    await admin.savePlan(pro.tenant.id, "clinic", "none", pro.tenant.modules);
    await approvedClinic("Basic Teeth");
    await ensureDemo(NOW);
    const pending = await admin.createClinic({ brandName: "Waiting Dental", contactNumber: "9845099999", email: "w@w.in", location: "HSR, Bengaluru", mapsLink: "https://maps.app.goo.gl/w" });
    const x = await businessSummary(NOW);
    expect(x.mrrInr).toBe(5999 + 2999);
    expect(x.clinics.approved).toBe(2);
    expect(x.usage.find((u) => u.demo)).toBeTruthy();
    expect(x.attention.some((a) => a.tenantId === pending.id && a.kind === "review")).toBe(true);
    expect(x.attention.filter((a) => a.kind === "billing").length).toBe(2); // no payment recorded yet
    expect(x.series.labels).toHaveLength(30);
    // Nothing patient-shaped leaves the summary.
    expect(JSON.stringify(x)).not.toMatch(/Asha Rao|9845011001/);
  });

  it("emails the digest once a day, with clinic names and counts only", async () => {
    await approvedClinic("Digest Dental");
    const text = await digestText(NOW);
    expect(text).toMatch(/MRR ₹/);
    expect(text).toMatch(/Digest Dental/);
    process.env.OPS_EMAIL = "ops@radana.in";
    try {
      expect(await sendDigest(NOW)).toBe(true);
      expect(await sendDigest(new Date(NOW.getTime() + 3600_000))).toBe(false);
    } finally {
      delete process.env.OPS_EMAIL;
    }
  });
});

/** A scripted model: answers each round from a list. */
function scripted(rounds: ((msgs: Parameters<ModelFn>[0]["messages"]) => (TextBlock | ToolUse)[])[]): ModelFn {
  let i = 0;
  return async ({ messages }) => {
    const content = rounds[Math.min(i++, rounds.length - 1)](messages);
    return { content, stop_reason: content.some((c) => c.type === "tool_use") ? "tool_use" : "end_turn" };
  };
}
const use = (name: string, input: Record<string, unknown>): ToolUse => ({ type: "tool_use", id: `t_${name}`, name, input });

describe("Ops assistant", () => {
  it("reads with tools, proposes a change, and changes nothing until Ops confirms", async () => {
    const { tenant } = await approvedClinic("Radha Dental Care");
    let sawData = "";
    setAssistantModel(scripted([
      () => [use("clinic_details", { clinic: "radha" })],
      (m) => { sawData = JSON.stringify(m.at(-1)); return [use("set_plan", { clinic: "Radha", plan: "pro" })]; },
      () => [{ type: "text", text: "I've proposed moving Radha Dental Care to Pro." }],
    ]));
    const out = await chat([{ role: "user", text: "Move Radha to Pro" }], NOW);
    expect(sawData).toContain("Radha Dental Care");
    expect(out.looked).toContain("clinic details");
    expect(out.proposals).toHaveLength(1);
    expect(out.proposals[0].summary).toBe("Move Radha Dental Care to Pro");
    expect((await store.getTenant(tenant.id))!.plan).toBe("website"); // not changed yet

    const r = await confirmProposal(out.proposals[0].token, "https://radana.in", NOW);
    expect(r.message).toMatch(/now on Pro/);
    expect((await store.getTenant(tenant.id))!.plan).toBe("clinic");
    expect((await store.listAudit({ tenantId: tenant.id })).some((a) => a.actorLabel === "Ops (assistant)")).toBe(true);
    // Single use, signed, and it expires.
    await expect(confirmProposal(out.proposals[0].token, "https://radana.in", NOW)).rejects.toThrow(/already/);
    const [body, mac] = out.proposals[0].token.split(".");
    const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(body, "base64url").toString()), input: { clinic: "Radha", plan: "advanced" } })).toString("base64url");
    await expect(confirmProposal(`${forged}.${mac}`, "https://radana.in", NOW)).rejects.toThrow(/can't be confirmed/);
  });

  it("expired proposals can't be confirmed", async () => {
    await approvedClinic("Late Dental");
    setAssistantModel(scripted([() => [use("suspend_clinic", { clinic: "Late Dental", suspend: true })], () => [{ type: "text", text: "Proposed." }]]));
    const out = await chat([{ role: "user", text: "suspend late dental" }], NOW);
    await expect(confirmProposal(out.proposals[0].token, "x", new Date(NOW.getTime() + 16 * 60_000))).rejects.toThrow(/expired/);
  });

  it("edits website text only within the advertising rules, and saves code requests as notes", async () => {
    const { tenant } = await approvedClinic("Site Dental");
    setAssistantModel(scripted([
      () => [use("edit_website", { clinic: "Site Dental", tagline: "The best dentist in Bengaluru" }), use("edit_website", { clinic: "Site Dental", hours: "Mon–Sat 10:00–20:00" }), use("save_change_request", { title: "Dark mode in Studio", detail: "Patil wants dark mode" })],
      () => [{ type: "text", text: "Two changes proposed; dark mode saved as a request." }],
    ]));
    const out = await chat([{ role: "user", text: "update site" }], NOW);
    expect(out.proposals).toHaveLength(2);
    await expect(confirmProposal(out.proposals[0].token, "x", NOW)).rejects.toThrow(/advertising rules/);
    await confirmProposal(out.proposals[1].token, "x", NOW);
    expect((await store.getTenant(tenant.id))!.site.draft.hours).toBe("Mon–Sat 10:00–20:00");
    expect((await listChangeRequests())[0].title).toBe("Dark mode in Studio");
  });

  it("asks which clinic when a name matches several, and never returns patient details", async () => {
    await approvedClinic("Smile One");
    await approvedClinic("Smile Two");
    await ensureDemo(NOW);
    let toolOut = "";
    setAssistantModel(scripted([
      () => [use("set_plan", { clinic: "Smile", plan: "pro" }), use("list_clinics", {}), use("clinic_details", { clinic: "Smile Care (demo)" })],
      (m) => { toolOut = JSON.stringify(m.at(-1)); return [{ type: "text", text: "Which Smile?" }]; },
    ]));
    const out = await chat([{ role: "user", text: "move smile to pro" }], NOW);
    expect(out.proposals).toHaveLength(0);
    expect(toolOut).toMatch(/matches \d clinics/);
    expect(toolOut).not.toMatch(/Asha Rao|Vikram Shetty|9845011001|Deepa Iyer/);
  });
});

describe("roles from Ops", () => {
  it("adds reception and doctor logins only when the clinic has the clinic software, and flags a missing reception", async () => {
    const { tenant } = await approvedClinic("Roles Dental");
    await expect(admin.addLogin(tenant.id, "desk@roles.in", "reception")).rejects.toThrow(/Pro or Advanced/);
    await admin.savePlan(tenant.id, "clinic", "none", tenant.modules);
    let x = await businessSummary(NOW);
    expect(x.attention.some((a) => a.tenantId === tenant.id && a.kind === "roles")).toBe(true);
    await admin.addLogin(tenant.id, "desk@roles.in", "reception");
    await admin.addLogin(tenant.id, "dr@roles.in", "doctor");
    const roles = (await store.listMembershipsForTenant(tenant.id)).map((m) => m.role).sort();
    expect(roles).toEqual(["doctor", "owner", "reception"]);
    x = await businessSummary(NOW);
    expect(x.attention.some((a) => a.tenantId === tenant.id && a.kind === "roles")).toBe(false);
  });
});

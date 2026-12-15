// Clinic AI in Studio and the "Ask us" chat on clinic websites.
import { describe, it, expect, afterEach } from "vitest";
import { freshStore, cookieFor } from "./helpers";
import { store } from "@/lib/store";
import { withClinic } from "@/lib/auth/clinic-scope";
import { ensureDemo } from "@/lib/demo-mode";
import { setAgentModel, type ModelFn, type ToolUse, type TextBlock, type Msg } from "@/lib/ai/agent";
import { clinicChat, confirmClinicChange, scrubNames, revealCodes } from "@/lib/clinic/assistant";
import { siteChatReply, siteSystem, claimsAdRisk } from "@/lib/site-chat";
import { DEMOS } from "@/lib/demo";
import * as admin from "@/lib/admin";

freshStore();
afterEach(() => setAgentModel(null));

const NOW = new Date("2026-12-16T04:30:00Z"); // 10:00 am India
const use = (name: string, input: Record<string, unknown>): ToolUse => ({ type: "tool_use", id: `t_${name}_${Math.random()}`, name, input });
function scripted(rounds: ((msgs: Msg[]) => (TextBlock | ToolUse)[])[], seen: string[] = []): ModelFn {
  let i = 0;
  return async ({ messages, system }) => {
    seen.push(system, JSON.stringify(messages));
    const content = rounds[Math.min(i++, rounds.length - 1)](messages);
    return { content, stop_reason: content.some((c) => c.type === "tool_use") ? "tool_use" : "end_turn" };
  };
}

async function demoDesk() {
  const { tenant, logins } = await ensureDemo(NOW);
  return { tenant, desk: await withClinic(await cookieFor(logins.reception.id, tenant.id)), owner: await withClinic(await cookieFor(logins.owner.id, tenant.id)) };
}

describe("clinic AI", () => {
  it("never sends patient names or phones to the AI, and shows names back on the clinic's screen", async () => {
    const { desk } = await demoDesk();
    expect(await scrubNames(desk, "when is Asha Rao coming? and Vikram?")).toMatch(/when is P-\d{4} coming\? and P-\d{4}\?/);
    const seen: string[] = [];
    setAgentModel(scripted([
      () => [use("day_schedule", {}), use("website_requests", {})],
      (m) => { const last = JSON.stringify(m.at(-1)); const code = last.match(/P-\d{4}/)![0]; return [{ type: "text", text: `${code} is next.` }]; },
    ], seen));
    const out = await clinicChat(desk, [{ role: "user", text: "Is Asha Rao here yet?" }], NOW);
    const sent = seen.join("\n");
    for (const secret of ["Asha Rao", "Vikram Shetty", "Deepa Iyer", "9845011001", "Diabetic"]) expect(sent).not.toContain(secret);
    expect(out.reply).toMatch(/^[A-Z][a-z]+ [A-Z][a-z]+ \(P-\d{4}\) is next\.$/);
    expect(await revealCodes(desk, "Asha Rao (P-0001)")).toBe("Asha Rao (P-0001)"); // no double names
  });

  it("books only after Confirm, as the person who confirmed, and the token can't be reused or moved", async () => {
    const { tenant, desk, owner } = await demoDesk();
    const p = (await store.clinic.searchPatients(tenant.id, "Asha"))[0];
    setAgentModel(scripted([
      () => [use("book_appointment", { patient_code: p.code, date: "2026-12-17", time: "15:00", minutes: 30, chair: "Chair 2" })],
      () => [{ type: "text", text: "Proposed." }],
    ]));
    const before = (await store.clinic.listPatientAppointments(p.id)).length;
    const out = await clinicChat(desk, [{ role: "user", text: "book Asha tomorrow 3pm chair 2" }], NOW);
    expect(out.proposals[0].summary).toContain("Asha Rao (P-");
    expect((await store.clinic.listPatientAppointments(p.id)).length).toBe(before);
    await expect(confirmClinicChange(owner, out.proposals[0].token, NOW)).rejects.toThrow(/someone else/);
    const msg = await confirmClinicChange(desk, out.proposals[0].token, NOW);
    expect(msg).toMatch(/Booked Asha Rao \(P-\d{4}\) on 2026-12-17 at 15:00/);
    expect((await store.clinic.listPatientAppointments(p.id)).length).toBe(before + 1);
    await expect(confirmClinicChange(desk, out.proposals[0].token, NOW)).rejects.toThrow(/already/);
  });

  it("is for Advanced clinics only", async () => {
    const { tenant, desk } = await demoDesk();
    await admin.savePlan(tenant.id, "clinic", "none", tenant.modules);
    const proDesk = await withClinic(await cookieFor(desk.login.id, tenant.id));
    await expect(clinicChat(proDesk, [{ role: "user", text: "hi" }], NOW)).rejects.toThrow(/Advanced/);
  });
});

describe("website chat", () => {
  it("answers from the website facts only, and opens booking when asked", async () => {
    const sys = siteSystem(DEMOS["demo-premium"]);
    expect(sys).toContain(DEMOS["demo-premium"].displayName);
    expect(sys).toMatch(/Never invent/);
    setAgentModel(scripted([() => [{ type: "text", text: "Sure, I'll open the booking form for you. [[BOOK]]" }]]));
    const r = await siteChatReply("demo-premium", [{ role: "user", text: "I want to book" }], "1.2.3.4", NOW);
    expect(r).toEqual({ reply: "Sure, I'll open the booking form for you.", book: true });
  });

  it("won't let an advertising claim through, but allows ruling one out", async () => {
    expect(claimsAdRisk("Our treatment is painless.")).toBe(true);
    expect(claimsAdRisk("We can't promise it will be painless, but the doctor will explain.")).toBe(false);
    setAgentModel(scripted([() => [{ type: "text", text: "We are the best clinic in Bengaluru." }]]));
    const r = await siteChatReply("demo-premium", [{ role: "user", text: "are you good?" }], "1.2.3.5", NOW);
    expect(r.reply).not.toMatch(/best/);
  });

  it("is off for unknown or offline sites and has a per-visitor limit", async () => {
    await expect(siteChatReply("no-such-clinic", [{ role: "user", text: "hi" }], "1.1.1.1", NOW)).rejects.toThrow(/Not found/);
    setAgentModel(scripted([() => [{ type: "text", text: "Hello." }]]));
    for (let i = 0; i < 20; i++) await siteChatReply("demo-modern", [{ role: "user", text: "hi" }], "9.9.9.9", NOW);
    await expect(siteChatReply("demo-modern", [{ role: "user", text: "hi" }], "9.9.9.9", NOW)).rejects.toThrow(/limit/);
  });
});

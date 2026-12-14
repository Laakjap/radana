// The tooth chatbot on radana.in.
import { describe, it, expect, afterEach } from "vitest";
import { freshStore, inspectStore } from "./helpers";
import { chatReply, takeLead, setChatWriter, CHAT_PER_DAY, listLeads, markLead } from "@/lib/chat";
import { CHAT_SYSTEM, FACT_SHEET } from "@/lib/fact-sheet";

freshStore();
afterEach(() => { setChatWriter(null); delete process.env.OPS_EMAIL; });

describe("tooth chatbot", () => {
  it("the fact sheet carries today's prices and labels the pilot honestly", () => {
    for (const p of ["₹2,999", "₹5,999", "₹9,999", "₹15,000", "Basic", "Pro", "Advanced"]) expect(FACT_SHEET).toContain(p);
    expect(FACT_SHEET).toMatch(/IN PILOT[\s\S]*AI receptionist/);
    expect(FACT_SHEET).toMatch(/WhatsApp booking assistant[^\n]*Coming soon/);
    expect(CHAT_SYSTEM).toMatch(/No dental or medical advice/);
  });

  it("answers with the fact sheet as the system prompt, keeps only recent turns, and stops at the daily limit", async () => {
    let seen: { system: string; n: number } | null = null;
    setChatWriter(async (system, turns) => { seen = { system, n: turns.length }; return "Clinic is ₹3,499 a month."; });
    const turns = Array.from({ length: 30 }, (_, k) => ({ role: k % 2 ? "assistant" : "user", text: `msg ${k} <b>x</b>` }));
    turns.push({ role: "user", text: "price?" });
    expect(await chatReply("1.1.1.1", turns)).toBe("Clinic is ₹3,499 a month.");
    expect(seen!.system).toBe(CHAT_SYSTEM);
    expect(seen!.n).toBeLessThanOrEqual(12);
    for (let k = 1; k < CHAT_PER_DAY; k++) await chatReply("1.1.1.1", [{ role: "user", text: "hi" }]);
    await expect(chatReply("1.1.1.1", [{ role: "user", text: "hi" }])).rejects.toThrow(/today's limit/);
    expect(await chatReply("2.2.2.2", [{ role: "user", text: "hi" }])).toBeTruthy(); // per visitor
  });

  it("says it's offline (so the widget shows fixed answers) when the AI key is missing", async () => {
    delete process.env.ANTHROPIC_API_KEY;
    await expect(chatReply("3.3.3.3", [{ role: "user", text: "hi" }])).rejects.toThrow(/offline/);
  });

  it("takes a clinic's name and number for Ops, with consent", async () => {
    process.env.OPS_EMAIL = "ops@radana.in";
    await expect(takeLead("4.4.4.4", { clinic: "Smile Care", phone: "12345", consent: true })).rejects.toThrow(/10-digit/);
    await expect(takeLead("4.4.4.4", { clinic: "Smile Care", phone: "9845012345" })).rejects.toThrow(/may call/);
    await takeLead("4.4.4.4", { clinic: "Smile Care", phone: "98450 12345", note: "3 chairs", consent: true });
    const mail = (await inspectStore()).outbox.find((o) => o.template === "ops_lead");
    expect(mail?.data).toEqual({ clinic: "Smile Care" }); // no phone in email
    const [lead] = await listLeads();
    expect(lead).toMatchObject({ clinic: "Smile Care", phone: "+919845012345", note: "3 chairs", done: false });
    await markLead(lead.at, true);
    expect((await listLeads())[0].done).toBe(true);
  });
});

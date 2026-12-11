// "Write with AI": only clinic website facts go out, banned ad words are retried,
// lengths are capped, the daily limit holds, and nothing is sent without a key.
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { freshStore, approvedClinic } from "./helpers";
import { writeWithAi, setAiClient, buildPrompt, AI_WRITES_PER_CLINIC_PER_DAY } from "@/lib/ai-writer";
import { HttpError } from "@/lib/auth/errors";
import { publishDraft } from "@/lib/site-ops";
import { splitLocation } from "@/lib/site-defaults";

freshStore();

async function status(p: Promise<unknown>) {
  try {
    await p;
    return 200;
  } catch (e) {
    if (e instanceof HttpError) return e.status;
    throw e;
  }
}

let calls: { system: string; prompt: string }[] = [];
let replies: string[] = [];
beforeEach(() => {
  calls = [];
  replies = [];
  setAiClient(async (system, prompt) => {
    calls.push({ system, prompt });
    return replies.shift() ?? "Calm, careful dental care in HSR Layout.";
  });
});
afterEach(() => setAiClient(null));

describe("write with AI", () => {
  it("sends clinic facts and the ad rules, and returns the text", async () => {
    const a = await approvedClinic("Alpha Dental");
    const d = a.tenant.site.draft;
    const r = await writeWithAi(a.tenant.id, "tagline", d);
    expect(r.text).toBe("Calm, careful dental care in HSR Layout.");
    expect(calls[0].system).toMatch(/no superlatives/i);
    expect(calls[0].prompt).toContain(d.displayName);
  });

  it("asks again when the reply uses banned ad words", async () => {
    const a = await approvedClinic("Alpha Dental");
    replies = ["The best painless dentist in town", "Gentle dental care for families"];
    const r = await writeWithAi(a.tenant.id, "tagline", a.tenant.site.draft);
    expect(calls).toHaveLength(2);
    expect(calls[1].prompt).toMatch(/aren't allowed \(best, painless\)/);
    expect(r.text).toBe("Gentle dental care for families");
    expect(r.warnings).toEqual([]);
  });

  it("caps the length and strips quotes", async () => {
    const a = await approvedClinic("Alpha Dental");
    replies = [`"${"Kind care for every smile. ".repeat(10)}"`];
    const r = await writeWithAi(a.tenant.id, "seoTitle", a.tenant.site.draft);
    expect(r.text.length).toBeLessThanOrEqual(65);
    expect(r.text.startsWith('"')).toBe(false);
  });

  it("writes a doctor's bio only for a doctor on this draft", async () => {
    const a = await approvedClinic("Alpha Dental");
    const d = structuredClone(a.tenant.site.draft);
    d.doctors = [{ id: "doc1", name: "Dr Meera Rao", qualifications: "BDS, MDS", regNo: "", bio: "", photoUrl: "", videoUrl: "", role: "specialist" }];
    expect(buildPrompt("doctorBio", d, "doc1")).toContain("Dr Meera Rao, BDS, MDS");
    expect(await status(writeWithAi(a.tenant.id, "doctorBio", d, "nope"))).toBe(404);
  });

  it("refuses unknown fields", async () => {
    const a = await approvedClinic("Alpha Dental");
    expect(await status(writeWithAi(a.tenant.id, "phone", a.tenant.site.draft))).toBe(422);
    expect(calls).toHaveLength(0);
  });

  it("caps AI writes per clinic per day", async () => {
    const a = await approvedClinic("Alpha Dental");
    const b = await approvedClinic("Bravo Dental");
    const day = new Date("2027-02-01T09:00:00Z");
    for (let i = 0; i < AI_WRITES_PER_CLINIC_PER_DAY; i++) await writeWithAi(a.tenant.id, "tagline", a.tenant.site.draft, undefined, day);
    expect(await status(writeWithAi(a.tenant.id, "tagline", a.tenant.site.draft, undefined, day))).toBe(429);
    expect(await status(writeWithAi(b.tenant.id, "tagline", b.tenant.site.draft, undefined, day))).toBe(200);
  });

  it("says AI is off when there's no API key", async () => {
    setAiClient(null);
    const before = process.env.ANTHROPIC_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
    try {
      const a = await approvedClinic("Alpha Dental");
      expect(await status(writeWithAi(a.tenant.id, "about", a.tenant.site.draft))).toBe(503);
    } finally {
      if (before !== undefined) process.env.ANTHROPIC_API_KEY = before;
    }
  });
});

describe("small fixes", () => {
  it("never publishes the 24/7 Dantya line unless the voice module is on", async () => {
    const a = await approvedClinic("Alpha Dental");
    const { publishable } = await import("./helpers");
    const t = await publishable(a.tenant);
    t.site.draft.showDantyaLine = true;
    t.modules.voice = false;
    const r = await publishDraft(t, "Ops");
    expect(r).toEqual({ ok: true });
    expect(t.site.published!.showDantyaLine).toBe(false);
  });

  it("treats a bare 'Bangalore' as the city, not the area", () => {
    expect(splitLocation("Bangalore")).toEqual({ area: "", city: "Bengaluru" });
    expect(splitLocation("HSR Layout")).toEqual({ area: "HSR Layout", city: "Bengaluru" });
  });
});

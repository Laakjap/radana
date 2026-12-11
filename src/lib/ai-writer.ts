// "Write with AI" for clinic website text. Uses the Anthropic API.
// Only the clinic's own public website details are sent (name, area, doctors'
// names and qualifications, services, hours, and the text being improved).
// Never patient data. The result is a draft the clinic edits; the usual
// ad-wording checks and Ops review still apply before anything goes live.
import { store } from "./store";
import { HttpError } from "./auth/errors";
import { findAdRisk } from "./checks";
import type { SiteContent } from "./types";

export const AI_FIELDS = ["tagline", "about", "doctorBio", "serviceShort", "seoTitle", "seoDescription"] as const;
export type AiField = (typeof AI_FIELDS)[number];
export const AI_WRITES_PER_CLINIC_PER_DAY = 40;

const MAX: Record<AiField, number> = { tagline: 90, about: 700, doctorBio: 400, serviceShort: 120, seoTitle: 65, seoDescription: 160 };

const RULES = `You write website text for an Indian dental clinic.
Rules, always:
- Use only the facts given. Never invent numbers, years, awards, prices, equipment, patient counts or results.
- Indian dental advertising rules: no superlatives or comparisons ("best", "top", "No.1", "leading", "world-class"), no guarantees or promises of results ("painless", "100%", "permanent"), no discounts or "free treatment".
- Warm, plain, trustworthy English that a patient in India understands. No hype, no emojis, no hashtags, no exclamation marks.
- Fix spelling and grammar in anything the clinic wrote, keeping its meaning.
- Reply with the text only: no quotes, no labels, no explanation.`;

function facts(d: SiteContent) {
  const place = [d.area, d.city].filter(Boolean).join(", ");
  const docs = d.doctors.filter((x) => x.name).map((x) => `${x.name}${x.qualifications ? ` (${x.qualifications})` : ""}, ${x.role}`);
  const services = d.services.filter((s) => s.title).map((s) => s.title);
  return [
    `Clinic name: ${d.displayName}`,
    place && `Location: ${place}`,
    d.hours && `Hours: ${d.hours}`,
    docs.length && `Doctors: ${docs.join("; ")}`,
    services.length && `Services: ${services.join(", ")}`,
    d.about && `About (written by the clinic): ${d.about}`,
  ].filter(Boolean).join("\n");
}

export function buildPrompt(field: AiField, d: SiteContent, itemId?: string): string {
  const f = facts(d);
  switch (field) {
    case "tagline":
      return `${f}\n\nCurrent headline: ${d.tagline || "(none)"}\n\nWrite one headline for the top of the website, under ${MAX.tagline} characters. Calm and specific to this clinic.`;
    case "about":
      return `${f}\n\nWrite the "About the clinic" text: 2 to 4 short sentences, under ${MAX.about} characters. If the clinic wrote an About text, improve it and keep every fact in it; add nothing that isn't in the facts.`;
    case "doctorBio": {
      const doc = d.doctors.find((x) => x.id === itemId);
      if (!doc) throw new HttpError(404, "Not found.");
      return `${f}\n\nDoctor: ${doc.name || "(no name yet)"}${doc.qualifications ? `, ${doc.qualifications}` : ""}, ${doc.role}.\nCurrent bio: ${doc.bio || "(none)"}\n\nWrite a short bio for this doctor, 1 to 3 sentences, under ${MAX.doctorBio} characters, in the third person. Use only what's given.`;
    }
    case "serviceShort": {
      const s = d.services.find((x) => x.id === itemId);
      if (!s) throw new HttpError(404, "Not found.");
      return `${f}\n\nService: ${s.title}\nCurrent line: ${s.short || "(none)"}\n\nWrite one plain sentence, under ${MAX.serviceShort} characters, that tells a patient what this treatment is for. No promises.`;
    }
    case "seoTitle":
      return `${f}\n\nWrite a Google search title for the clinic's homepage, 30 to ${MAX.seoTitle} characters, in the form "Dental clinic in <area> | <clinic name>" or close to it. Don't repeat the city.`;
    case "seoDescription":
      return `${f}\n\nWrite a Google search description, 70 to ${MAX.seoDescription} characters: what the clinic offers and where, ending with an invitation to book or call.`;
  }
}

export type AiClient = (system: string, prompt: string) => Promise<string>;
let clientOverride: AiClient | null = null;
/** Tests swap in a fake so nothing is sent to Anthropic. */
export function setAiClient(c: AiClient | null) {
  clientOverride = c;
}

const anthropic: AiClient = async (system, prompt) => {
  const key = process.env.ANTHROPIC_API_KEY?.trim();
  if (!key) throw new HttpError(503, "AI writing isn't switched on yet.");
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL?.trim() || "claude-haiku-5-5",
      max_tokens: 400,
      system,
      messages: [{ role: "user", content: prompt }],
    }),
  });
  if (!res.ok) {
    console.error("Anthropic API error", res.status, (await res.text().catch(() => "")).slice(0, 300));
    throw new HttpError(502, "The AI writer is busy. Try again in a minute.");
  }
  const j = (await res.json()) as { content?: { type: string; text?: string }[] };
  return (j.content ?? []).filter((b) => b.type === "text").map((b) => b.text ?? "").join("").trim();
};

function tidy(s: string, max: number) {
  let t = s.trim().replace(/^["'“”]+|["'“”]+$/g, "").replace(/\s+\n/g, "\n").trim();
  if (t.length > max) {
    const cut = t.slice(0, max);
    const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("."));
    t = end > max * 0.6 ? cut.slice(0, end + 1) : cut.replace(/\s+\S*$/, "");
  }
  return t;
}

export async function writeWithAi(tenantId: string, field: unknown, draft: SiteContent, itemId?: string, now = new Date()) {
  if (!AI_FIELDS.includes(field as AiField)) throw new HttpError(422, "That field can't be written with AI.");
  const f = field as AiField;
  const prompt = buildPrompt(f, draft, itemId);
  const used = await store.hit(`ai:${tenantId}:${now.toISOString().slice(0, 10)}`);
  if (used > AI_WRITES_PER_CLINIC_PER_DAY) throw new HttpError(429, "That's the AI writing limit for today. Try again tomorrow.");
  const ask = clientOverride ?? anthropic;
  let text = tidy(await ask(RULES, prompt), MAX[f]);
  const risky = findAdRisk(text);
  if (risky.length) {
    text = tidy(await ask(RULES, `${prompt}\n\nYour last answer used words that aren't allowed (${risky.join(", ")}). Write it again without them.`), MAX[f]);
  }
  if (!text) throw new HttpError(502, "The AI writer came back empty. Try again.");
  return { text, warnings: findAdRisk(text) };
}

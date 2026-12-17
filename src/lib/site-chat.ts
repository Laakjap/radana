// "Ask us": the AI chat on every clinic website. It answers patients' questions from the
// clinic's own published website (hours, address, doctors, services, prices if listed,
// FAQs) and, when they want a visit, opens the usual booking form, which lands at reception.
// - It never diagnoses or gives treatment advice; emergencies go to a phone call.
// - Patients are told it's AI and asked not to share health details; chats aren't stored.
// - Indian dental advertising rules apply to its answers too.
import { store } from "./store";
import { HttpError } from "./auth/errors";
import { visitorHash } from "./auth/crypto";
import { findTenantByKey, isLive } from "./resolve";
import { DEMOS } from "./demo";
import { findAdRisk } from "./checks";
import { anthropicModel, modelOr, toMessages, type TextBlock } from "./ai/agent";
import type { SiteContent } from "./types";

export const SITE_CHAT_PER_VISITOR = 20; // a day, per clinic site
export const SITE_CHAT_PER_CLINIC = 400; // a day
const BOOK = "[[BOOK]]";
const model = anthropicModel("ANTHROPIC_MODEL", "claude-haiku-5-5", "offline");

export function siteFacts(c: SiteContent) {
  const lines = [
    `Clinic: ${c.displayName}`,
    c.tagline && `About in one line: ${c.tagline}`,
    c.about && `About: ${c.about}`,
    (c.address || c.area || c.city) && `Address: ${[c.address, c.area, c.city].filter(Boolean).join(", ")}`,
    c.mapsLink && `Google Maps: ${c.mapsLink}`,
    c.hours && `Hours: ${c.hours}${c.sundayRule ? `; ${c.sundayRule}` : ""}`,
    c.phone && `Phone: ${c.phone}`,
    c.whatsapp && `WhatsApp: ${c.whatsapp}`,
    c.email && `Email: ${c.email}`,
    c.doctors.length && `Doctors: ${c.doctors.filter((d) => d.name).map((d) => `${d.name}${d.qualifications ? ` (${d.qualifications})` : ""}${d.bio ? `: ${d.bio}` : ""}`).join(" | ")}`,
    c.services.length && `Treatments: ${c.services.map((s) => `${s.title}${s.short ? ` (${s.short})` : ""}${s.priceFrom ? `, from ₹${s.priceFrom}` : ""}`).join(" | ")}`,
    (c.branches ?? []).length && `Branches: ${(c.branches ?? []).map((b) => `${b.name}: ${b.address}${b.hours ? `, ${b.hours}` : ""}${b.phone ? `, ${b.phone}` : ""}`).join(" | ")}`,
    c.faqs.length && `FAQs: ${c.faqs.map((f) => `Q: ${f.q} A: ${f.a}`).join(" | ")}`,
  ];
  return lines.filter(Boolean).join("\n");
}

export function siteSystem(c: SiteContent) {
  return `You are the AI assistant on ${c.displayName}'s website, an Indian dental clinic. You answer patients' questions about the clinic, using ONLY the facts below.

${siteFacts(c)}

Rules:
- If the facts don't say (a price, a doctor's timing, whether they do a treatment), say you're not sure and suggest calling or booking a visit. Never invent anything.
- No diagnosis, no treatment advice, no medicines. For a dental problem, say the doctor will check it at a visit.
- Emergency signs (heavy bleeding, face swelling, trouble breathing or swallowing, an injury to the face or jaw, high fever with tooth pain): tell them to call the clinic now${c.phone ? ` on ${c.phone}` : ""}, or 108 if it's severe.
- Don't ask for health details, phone numbers or names in the chat. If they want to book, say you'll open the booking form and end your reply with ${BOOK}.
- Indian dental advertising rules: never say best, top, No.1, painless, 100%, guaranteed, permanent, or promise results; no discounts.
- Reply in the patient's language (English, Hindi, Kannada, Tamil, Telugu, Marathi...). Warm and plain, at most 80 words. No emojis.`;
}

async function contentFor(key: string): Promise<{ content: SiteContent; clinicId: string | null } | null> {
  if (DEMOS[key]) return { content: DEMOS[key], clinicId: null };
  const t = await findTenantByKey(key);
  if (!t || !isLive(t) || !t.site.published) return null;
  return { content: t.site.published, clinicId: t.id };
}

/** An advertising-rule word used as a claim ("painless treatment"), not when ruled out ("we can't promise painless"). */
export function claimsAdRisk(text: string) {
  return text.split(/(?<=[.!?\n])\s+/).some((sentence) => findAdRisk(sentence).length > 0 && !/\b(not|no|never|cannot|can't|won't|don't|doesn't|isn't)\b/i.test(sentence));
}

export async function siteChatReply(key: string, turnsIn: unknown, ip: string, now = new Date()) {
  const site = await contentFor(key);
  if (!site || site.content.aiChat === false) throw new HttpError(404, "Not found.");
  const messages = toMessages(turnsIn, 12, 600);
  const day = now.toISOString().slice(0, 10);
  if ((await store.hit(`sitechat:${key}:${visitorHash(ip)}:${day}`)) > SITE_CHAT_PER_VISITOR) throw new HttpError(429, "That's today's limit for the chat. Please call or book a visit.");
  if ((await store.hit(`sitechat:${key}:${day}`)) > SITE_CHAT_PER_CLINIC) throw new HttpError(503, "offline");
  const r = await modelOr(model)({ system: siteSystem(site.content), messages, tools: [], maxTokens: 350 });
  let text = r.content.filter((b): b is TextBlock => b.type === "text").map((b) => b.text).join("").trim();
  const book = text.includes(BOOK);
  text = text.replaceAll(BOOK, "").trim();
  // A last guard: never show an advertising-rule word the model slipped in.
  if (claimsAdRisk(text)) text = `I can't answer that well here. Please call${site.content.phone ? ` ${site.content.phone}` : " the clinic"} or book a visit and the doctor will help.`;
  return { reply: text.slice(0, 1200) || "Sorry, could you ask that again?", book };
}

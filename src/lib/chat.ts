// The tooth chatbot on radana.in. Answers from the fact sheet only (Claude Haiku),
// 30 messages a visitor a day, and takes a clinic's name and number as a lead for Ops.
import { store } from "./store";
import { HttpError } from "./auth/errors";
import { visitorHash } from "./auth/crypto";
import { normalizePhone } from "./phone";
import { notifyOps } from "./notify";
import { CHAT_SYSTEM } from "./fact-sheet";

export const CHAT_PER_DAY = 30;
const MAX_TURNS = 12;

export type ChatTurn = { role: "user" | "assistant"; text: string };
export type ChatWriter = (system: string, turns: ChatTurn[]) => Promise<string>;
let writerOverride: ChatWriter | null = null;
export function setChatWriter(w: ChatWriter | null) { writerOverride = w; }

const anthropic: ChatWriter = async (system, turns) => {
  const key = process.env.ANTHROPIC_API_KEY?.trim();
  if (!key) throw new HttpError(503, "offline");
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL?.trim() || "claude-haiku-5-5",
      max_tokens: 400,
      system,
      messages: turns.map((t) => ({ role: t.role, content: t.text })),
    }),
  });
  if (!res.ok) {
    console.error("Anthropic API error (chat)", res.status, (await res.text().catch(() => "")).slice(0, 200));
    throw new HttpError(503, "offline");
  }
  const j = (await res.json()) as { content?: { type: string; text?: string }[] };
  return (j.content ?? []).filter((b) => b.type === "text").map((b) => b.text ?? "").join("").trim();
};

const day = () => new Date().toISOString().slice(0, 10);

/** One reply. Throws 429 past the daily limit and 503 ("offline") when the AI can't be reached; the widget then shows canned answers. */
export async function chatReply(ip: string, turnsIn: unknown) {
  if (!Array.isArray(turnsIn) || !turnsIn.length) throw new HttpError(422, "Say something first.");
  const turns: ChatTurn[] = (turnsIn as Record<string, unknown>[]).slice(-MAX_TURNS)
    .map((t) => ({ role: t?.role === "assistant" ? "assistant" as const : "user" as const, text: String(t?.text ?? "").replace(/<[^>]*>/g, "").slice(0, 800) }))
    .filter((t) => t.text.trim());
  while (turns.length && turns[0].role !== "user") turns.shift();
  if (!turns.length || turns[turns.length - 1].role !== "user") throw new HttpError(422, "Say something first.");
  const n = await store.hit(`chat:${visitorHash(ip)}:${day()}`);
  if (n > CHAT_PER_DAY) throw new HttpError(429, "That's today's limit for the chat. Email hello@radana.in, or leave your number and we'll call.");
  const text = await (writerOverride ?? anthropic)(CHAT_SYSTEM, turns);
  return text.slice(0, 1500) || "Sorry, I didn't catch that. Could you ask again?";
}

/** A clinic leaves its name and number; Ops gets an email. No patient data is asked for. */
export async function takeLead(ip: string, input: { clinic?: unknown; phone?: unknown; note?: unknown; consent?: unknown }) {
  const clinic = String(input.clinic ?? "").replace(/<[^>]*>/g, "").trim().slice(0, 80);
  const phone = normalizePhone(String(input.phone ?? ""));
  if (!clinic) throw new HttpError(422, "Enter your clinic's name.");
  if (!phone) throw new HttpError(422, "Enter a 10-digit mobile number.");
  if (input.consent !== true) throw new HttpError(422, "Tick that we may call or WhatsApp you.");
  const n = await store.hit(`lead:${visitorHash(ip)}:${day()}`);
  if (n > 3) throw new HttpError(429, "We already have your details. We'll be in touch.");
  const note = String(input.note ?? "").replace(/<[^>]*>/g, "").trim().slice(0, 300);
  // Kept in the database for Ops (emails never carry phone numbers); newest first, last 200.
  const leads = (await store.getState<Lead[]>(LEADS_KEY)) ?? [];
  await store.setState(LEADS_KEY, [{ at: new Date().toISOString(), clinic, phone, note, done: false }, ...leads].slice(0, 200));
  await notifyOps("ops_lead", { clinic });
}

export interface Lead { at: string; clinic: string; phone: string; note: string; done: boolean }
export const LEADS_KEY = "chat_leads";
export const listLeads = async () => (await store.getState<Lead[]>(LEADS_KEY)) ?? [];
export async function markLead(at: string, done: boolean) {
  const leads = await listLeads();
  await store.setState(LEADS_KEY, leads.map((l) => (l.at === at ? { ...l, done } : l)));
}



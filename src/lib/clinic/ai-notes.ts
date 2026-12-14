// AI notes for doctors. The doctor records the consult (patient agreed first);
// the browser sends it in pieces of up to 25 seconds. Each piece goes to Sarvam
// speech-to-text (India) and comes back as English text; the audio is never stored.
// When the doctor stops, Claude turns the transcript into draft notes. Nothing is
// final until the doctor checks and signs, and the transcript is deleted at signing.
// Sending a transcript to Anthropic means health data leaves India: the clinic's
// privacy notice must say so (docs/PRIVACY-NOTICE-POINTS.md).
import { HttpError } from "../auth/errors";
import type { VisitNotes, ToothNote } from "./types";
import { NOTE_FIELDS } from "./types";

// Pricing v3: AI notes come with Advanced (clinic_pro, 150). Pro (clinic) has none. Earlier plans keep theirs.
export const AI_NOTES_PER_MONTH = (plan: string) => (plan === "clinic_pro" ? 150 : plan === "ai" ? 600 : plan === "core" ? 200 : 0);
export const MAX_PIECE_BYTES = 1_500_000; // ~25 s of Opus audio is far smaller
export const MAX_TRANSCRIPT = 24_000; // ~40 minutes of talk

export const aiNotesOn = (env: Record<string, string | undefined> = process.env) => !!env.SARVAM_API_KEY?.trim() && !!env.ANTHROPIC_API_KEY?.trim();

// Dental words Sarvam should expect (its "keyterms" hint, up to 50).
export const DENTAL_TERMS = [
  "RCT", "root canal", "IOPA", "OPG", "CBCT", "caries", "pulpitis", "periapical", "abscess", "scaling", "polishing", "gingivitis",
  "periodontitis", "crown", "zirconia", "PFM", "bridge", "implant", "extraction", "wisdom tooth", "impacted", "composite", "GIC",
  "amalgam", "denture", "aligners", "braces", "occlusal", "mesial", "distal", "buccal", "lingual", "palatal", "percussion", "mobility",
  "bleeding on probing", "pocket depth", "local anaesthesia", "lignocaine", "amoxicillin", "metronidazole", "ibuprofen", "paracetamol",
  "chlorhexidine", "sensitivity", "fluoride", "sealant", "temporary filling", "access opening", "obturation",
];

export type Transcriber = (audio: Blob, filename: string) => Promise<string>;
export type NotesWriter = (system: string, prompt: string) => Promise<string>;
let transcriberOverride: Transcriber | null = null;
let writerOverride: NotesWriter | null = null;
/** Tests swap these in so nothing leaves the machine. */
export function setAiNotesClients(t: Transcriber | null, w: NotesWriter | null) { transcriberOverride = t; writerOverride = w; }

const sarvam: Transcriber = async (audio, filename) => {
  const key = process.env.SARVAM_API_KEY?.trim();
  if (!key) throw new HttpError(503, "AI notes aren't switched on yet.");
  const form = new FormData();
  form.append("file", audio, filename);
  form.append("model", process.env.SARVAM_STT_MODEL?.trim() || "saaras:v4");
  form.append("mode", "translate"); // Kannada, Hindi, English or mixed speech -> English text
  const res = await fetch("https://api.sarvam.ai/speech-to-text", { method: "POST", headers: { "api-subscription-key": key }, body: form });
  if (!res.ok) {
    console.error("Sarvam STT error", res.status, (await res.text().catch(() => "")).slice(0, 300));
    throw new HttpError(502, "Couldn't hear that piece. Keep talking; the next piece will try again.");
  }
  const j = (await res.json()) as { transcript?: string };
  return (j.transcript ?? "").trim();
};

const anthropic: NotesWriter = async (system, prompt) => {
  const key = process.env.ANTHROPIC_API_KEY?.trim();
  if (!key) throw new HttpError(503, "AI notes aren't switched on yet.");
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_NOTES_MODEL?.trim() || process.env.ANTHROPIC_MODEL?.trim() || "claude-haiku-5-5",
      max_tokens: 1200,
      system,
      messages: [{ role: "user", content: prompt }],
    }),
  });
  if (!res.ok) {
    console.error("Anthropic API error", res.status, (await res.text().catch(() => "")).slice(0, 300));
    throw new HttpError(502, "The notes writer is busy. Try again in a minute; your recording is kept.");
  }
  const j = (await res.json()) as { content?: { type: string; text?: string }[] };
  return (j.content ?? []).filter((b) => b.type === "text").map((b) => b.text ?? "").join("").trim();
};

export const transcribe = (audio: Blob, filename: string) => (transcriberOverride ?? sarvam)(audio, filename);

const SYSTEM = `You write a dentist's visit notes from the transcript of a consultation in an Indian dental clinic.
The transcript is machine-translated to English from Kannada, Hindi and English speech, so expect mistakes and mixed speakers (doctor, patient, assistant).
Rules, always:
- Use only what was said. Never invent findings, diagnoses, teeth, doses or treatment. If something wasn't said, leave that field empty.
- Teeth use FDI numbering ("36" = lower left first molar). Only list a tooth if it was named or clearly described.
- Medicines: write exactly what the doctor said (name, strength, how often, how long). Don't add or correct doses.
- Short clinical English, as a dentist writes in a chart. No greetings or filler.
- Reply with one JSON object only, no other text:
{"complaint":"","findings":"","xray":"","diagnosis":"","doneToday":"","medicines":"","advice":"","teeth":[{"tooth":"36","note":"deep caries"}],"treatments":["names of treatments done today, as said"]}`;

export interface AiDraft { notes: VisitNotes; teeth: ToothNote[]; treatments: string[] }

function parseDraft(text: string): AiDraft {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) throw new HttpError(502, "The notes writer gave an unreadable answer. Try again.");
  let j: Record<string, unknown>;
  try { j = JSON.parse(m[0]); } catch { throw new HttpError(502, "The notes writer gave an unreadable answer. Try again."); }
  const s = (v: unknown, n = 1000) => (typeof v === "string" ? v.trim().slice(0, n) : "");
  const notes = Object.fromEntries(NOTE_FIELDS.map((k) => [k, s(j[k])])) as unknown as VisitNotes;
  const teeth = (Array.isArray(j.teeth) ? j.teeth : [])
    .map((t) => ({ tooth: s((t as Record<string, unknown>)?.tooth, 3), note: s((t as Record<string, unknown>)?.note, 120) }))
    .filter((t) => /^[1-8][1-8]$/.test(t.tooth))
    .slice(0, 32);
  const treatments = (Array.isArray(j.treatments) ? j.treatments : []).map((x) => s(x, 80)).filter(Boolean).slice(0, 12);
  return { notes, teeth, treatments };
}

export async function draftNotes(transcript: string, context: { reason: string; alerts: string }): Promise<AiDraft> {
  const prompt = `Reason for visit (from the booking): ${context.reason || "not given"}\nMedical alerts on file: ${context.alerts || "none"}\n\nTranscript:\n${transcript}`;
  return parseDraft(await (writerOverride ?? anthropic)(SYSTEM, prompt));
}

/** Matches the treatments the AI heard to the clinic's price list (whole-word overlap). */
export function matchTreatments<T extends { id: string; name: string; active: boolean }>(heard: string[], list: T[]): T[] {
  const STOP = new Set(["and", "the", "for", "with", "per", "done", "today", "session", "tooth", "teeth", "on"]);
  const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => (w.length > 2 || /^(rct|gic|pfm|opg)$/.test(w)) && !STOP.has(w));
  const out: T[] = [];
  for (const h of heard) {
    const hw = new Set(words(h));
    let best: T | null = null, score = 0;
    for (const p of list.filter((x) => x.active)) {
      const pw = words(p.name);
      const hit = pw.filter((w) => hw.has(w)).length;
      // Share of the shorter name matched, nudged towards the closer full match.
      const sc = hit ? hit / Math.min(pw.length, hw.size) + hit / pw.length / 10 : 0;
      if (sc > score) { score = sc; best = p; }
    }
    if (best && score >= 0.5 && !out.includes(best)) out.push(best);
  }
  return out;
}

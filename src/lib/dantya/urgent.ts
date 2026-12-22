// Emergencies on an AI receptionist call: spotted by plain word rules as well as by the AI,
// and shown to reception at once as a red alert on Today. Kept in small state, no SQL.
import { store } from "../store";
import { audit, loginActor, type Actor } from "../tenants";
import type { ClinicContext } from "../auth/clinic-scope";
import { requireAbility } from "../clinic/access";

// Swelling, heavy bleeding, trouble breathing or swallowing, injury, high fever.
const SIGNS: [string, RegExp][] = [
  ["Trouble breathing or swallowing", /\b(can'?t|cannot|can not|hard to|difficult\w* (?:in |to )?|trouble|unable to|struggling to|not able to)\s*(?:\w+\s){0,2}(breath\w*|swallow\w*)|chok(?:e|ing)|breathless/i],
  ["Bleeding", /bleed(?:ing|s)?\b.{0,30}\b(lot|heav\w*|stop\w*|non-?stop|badly|continu\w*|hours)|\b(heav\w*|lots? of|too much|non-?stop|continuous\w*|won'?t stop|not stopping)\b.{0,20}\b(blood|bleed\w*)/i],
  ["Swelling", /\b(swell\w*|swollen)\b/i],
  ["Injury", /\b(accident|injur\w*|knocked out|fell (?:down|off)|fallen (?:down|off)|hit (?:my|his|her|the) (?:face|jaw|mouth|teeth|tooth)|broken jaw|jaw (?:is )?broken|unconscious|fainted)\b/i],
  ["High fever", /\bhigh fever\b/i],
];
// Hindi, in either script. (\b doesn't work next to Hindi letters, so these have none.)
const SIGNS_HI: [string, RegExp][] = ([
  ["Trouble breathing or swallowing", "(सांस|साँस|saans|sans ).{0,20}(नहीं|नही|तकलीफ|दिक्कत|मुश्किल|परेशानी|फूल|nahi|taklee?f|dikkat|mushkil|pareshani)|(निगल|nigal).{0,15}(नहीं|नही|दिक्कत|मुश्किल|तकलीफ|nahi|dikkat|mushkil)|दम घुट|dum ghut"],
  ["Bleeding", "(खून|ख़ून|ब्लीडिंग|khoon|khun|bleeding).{0,25}(बंद नह|रुक नह|नहीं रुक|नही रुक|बहुत|ज़्यादा|ज्यादा|लगातार|band nah|ruk nah|nahin? ruk|bahut|zyada|jyada|lagatar)|(बहुत|ज़्यादा|ज्यादा|लगातार|bahut|zyada|jyada|lagatar) (सारा )?(खून|ख़ून|ब्लीडिंग|khoon|khun|bleeding)"],
  ["Swelling", "सूज|सुजन|soojan|sujan|suj ga|sooj ga"],
  ["Injury", "चोट|एक्सीडेंट|ऐक्सिडेंट|दुर्घटना|बेहोश|जबड़ा.{0,10}टूट|(सीढ़|बाइक|साइकिल).{0,20}गिर|chot lag|behosh|jabda.{0,10}toot"],
  ["High fever", "(तेज़|तेज|बहुत) बुखार|tez bukh?ar"],
] as [string, string][]).map(([l, r]) => [l, new RegExp(r.normalize("NFC"), "i")]);
// "सूजन नहीं है" is a no; "सूजन नहीं जा रही" (won't go down) is not.
const NEGATED_HI = /^\S*\s+(नहीं|नही|nahin?)(\s+(है|हैं|हुई|लगी|hai|hain|hui|lagi))?\s*($|[,.।]|और|लेकिन|बस|aur|lekin|bas)/i;
const NEGATED = /\b(no|not|without|isn'?t|don'?t have|doesn'?t have|never|any)\s+(?:\w+\s){0,2}$/i;

/** What kind of emergency the words describe, or "". Prefers a false alarm to a miss. */
export function emergencyIn(text: string): string {
  for (const [label, re] of SIGNS) {
    const m = re.exec(text);
    if (m && !NEGATED.test(text.slice(0, m.index))) return label;
  }
  const hi = text.normalize("NFC");
  for (const [label, re] of SIGNS_HI) {
    const m = re.exec(hi);
    if (m && !NEGATED_HI.test(hi.slice(m.index + m[0].length))) return label;
  }
  return "";
}

export interface UrgentCall { id: string; at: string; sign: string; name: string; phoneEnds: string; done: boolean }
const KEEP = 20, KEEP_MS = 24 * 3_600_000;
const key = (tenantId: string) => `dantya_urgent:${tenantId}`;
const fresh = (list: UrgentCall[] | null, now: Date) => (list ?? []).filter((x) => now.getTime() - Date.parse(x.at) < KEEP_MS).slice(0, KEEP);

/** Adds the alert, or fills in the name and number once the caller gives them. */
export async function flagUrgent(tenantId: string, a: Omit<UrgentCall, "at" | "done">, actor: Actor, now = new Date()) {
  const list = fresh(await store.getState<UrgentCall[]>(key(tenantId)), now);
  const old = list.find((x) => x.id === a.id);
  if (old) Object.assign(old, a);
  else list.unshift({ ...a, at: now.toISOString(), done: false });
  await store.setState(key(tenantId), list);
  if (!old) await audit(tenantId, actor, "Flagged an urgent call for reception");
}

export async function openUrgent(ctx: ClinicContext, now = new Date()) {
  requireAbility(ctx, "desk");
  return fresh(await store.getState<UrgentCall[]>(key(ctx.tenant.id)), now).filter((x) => !x.done);
}

export async function closeUrgent(ctx: ClinicContext, id: string, now = new Date()) {
  requireAbility(ctx, "desk");
  const list = fresh(await store.getState<UrgentCall[]>(key(ctx.tenant.id)), now);
  const x = list.find((u) => u.id === id);
  if (!x || x.done) return;
  x.done = true;
  await store.setState(key(ctx.tenant.id), list);
  await audit(ctx.tenant.id, loginActor(ctx.login), "Dealt with an urgent call");
}

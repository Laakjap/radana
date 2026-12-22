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
const NEGATED = /\b(no|not|without|isn'?t|don'?t have|doesn'?t have|never|any)\s+(?:\w+\s){0,2}$/i;

/** What kind of emergency the words describe, or "". Prefers a false alarm to a miss. */
export function emergencyIn(text: string): string {
  for (const [label, re] of SIGNS) {
    const m = re.exec(text);
    if (m && !NEGATED.test(text.slice(0, m.index))) return label;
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

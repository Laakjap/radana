// Subdomain rules (BR-9, BR-10, BR-57, BR-58). AALY enforces the same rules
// server-side (aaly/functions/clinics/subdomain_rules.py); this gives instant
// feedback and picks free names during onboarding.
import { store } from "./store";
import { slugify } from "./site-defaults";

export const SUBDOMAIN_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const HOLD_MONTHS = 6;

export function formatProblem(s: string): string | null {
  if (s.length < 3 || s.length > 40) return "Use 3 to 40 characters.";
  if (!SUBDOMAIN_RE.test(s)) return "Use lowercase letters and numbers, with single hyphens between them (not at the start or end).";
  return null;
}

/** null when the name can be given to `selfId`; otherwise why not. */
export async function subdomainProblem(name: string, selfId?: string, now = new Date()): Promise<string | null> {
  const f = formatProblem(name);
  if (f) return f;
  if ((await store.listReservedWords()).includes(name)) return "That name is reserved.";
  const taken = await store.getTenantBySlug(name);
  if (taken && taken.id !== selfId) return "That name is used by another clinic.";
  const hold = await store.getHold(name);
  if (hold && new Date(hold.holdUntil) > now && hold.fromTenantId !== selfId) return "That name was released recently and can't be reused yet.";
  return null;
}

export async function holdReleased(name: string, fromTenantId: string | null, now = new Date()) {
  if (!name || name.startsWith("x-")) return;
  const until = new Date(now);
  until.setMonth(until.getMonth() + HOLD_MONTHS);
  await store.upsertHold({ name, releasedAt: now.toISOString(), holdUntil: until.toISOString(), fromTenantId });
}

/** Picks a free subdomain from the clinic's name: name, then name-area, then name-2, name-3 ... */
export async function freeSubdomain(base: string, area: string, selfId?: string) {
  const root = (slugify(base) || "clinic").slice(0, 40).replace(/-+$/, "");
  const candidates = [root, slugify(`${base} ${area}`).slice(0, 40).replace(/-+$/, "")];
  for (let i = 2; i < 50; i++) candidates.push(`${root.slice(0, 36)}-${i}`);
  for (const c of candidates) if (c && !(await subdomainProblem(c, selfId))) return c;
  return `${root.slice(0, 30)}-${Date.now().toString(36)}`;
}

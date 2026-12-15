// Ops-only clinic administration. Every function here assumes the caller has
// already passed requireOps() (app/ops/actions.ts does that for each action).
// Kept free of Next.js form handling so the tests can call it directly.
import { store } from "./store";
import { DuplicateError } from "./store/errors";
import type { BookingStatus, CarePlan, Modules, Plan, Tenant, TenantStatus } from "./types";
import { audit, newTenant, OPS, publicName, rotatePreview, seedSiteFromOnboarding, type Actor } from "./tenants";
import { onboardingChecks, blocking, MAPS_RE } from "./checks";
import { freeSubdomain, holdReleased, subdomainProblem } from "./subdomains";
import { issueLink, normEmail, emailOk } from "./auth/studio";
import { normalizePhone } from "./phone";
import { refreshSite } from "./cache";
import { publishDraft, restoreVersion, vercelAddDomain } from "./site-ops";
import { canMoveBooking } from "./booking";
import { isPlan, PLANS } from "./plans";

export class AdminError extends Error {}
const fail = (m: string): never => {
  throw new AdminError(m);
};

/** The clinic, or an AdminError if it doesn't exist. */
export const loadClinic = (id: string) => load(id);

async function load(id: string) {
  const t = await store.getTenant(id);
  if (!t) fail("Clinic not found.");
  return t!;
}

// BR-13: allowed clinic status moves.
const MOVES: Record<TenantStatus, TenantStatus[]> = {
  draft: ["pending_review"],
  pending_review: ["approved", "changes_requested", "rejected"],
  changes_requested: ["pending_review"],
  approved: ["suspended"],
  suspended: ["approved"],
  rejected: [],
};
export const canMove = (from: TenantStatus, to: TenantStatus) => MOVES[from].includes(to);
function move(t: Tenant, to: TenantStatus) {
  if (!canMove(t.status, to)) fail(`A clinic can't go from "${t.status}" to "${to}".`);
  t.status = to;
}

const clean = (v: string, n = 200) => v.replace(/<[^>]*>/g, "").trim().slice(0, n);

export interface ClinicInput {
  registeredName: string;
  brandName: string;
  contactNumber: string;
  email: string;
  location: string;
  mapsLink: string;
  plan: Plan;
  carePlan: CarePlan;
}

/** A clinic Ops signed in person. It starts "in review" so Ops approves it the normal way. */
export async function createClinic(input: Partial<ClinicInput>) {
  const name = clean(input.brandName ?? "");
  if (!name) fail("Clinic name is required.");
  const { tenant } = newTenant({
    registeredName: clean(input.registeredName ?? "") || name,
    brandName: name,
    contactNumber: clean(input.contactNumber ?? "", 20),
    email: normEmail(input.email ?? ""),
    location: clean(input.location ?? ""),
    mapsLink: clean(input.mapsLink ?? "", 300),
    plan: isPlan(input.plan) ? input.plan : "website",
    carePlan: (["none", "basic", "growth"] as const).includes(input.carePlan as CarePlan) ? input.carePlan! : "none",
    source: "ops",
    status: "pending_review",
    submittedAt: new Date().toISOString(),
  });
  seedSiteFromOnboarding(tenant);
  tenant.domain.subdomain = await freeSubdomain(name, tenant.area);
  const t = await store.createTenant(tenant);
  await audit(t.id, OPS, "Created clinic in Ops");
  return t;
}

export async function saveClinicDetails(id: string, f: Partial<Record<"registeredName" | "brandName" | "contactNumber" | "email" | "location" | "mapsLink", string>>) {
  const t = await load(id);
  for (const k of ["registeredName", "brandName", "contactNumber", "location", "mapsLink"] as const) if (f[k] !== undefined) t[k] = clean(f[k]!, 300);
  if (f.email !== undefined) t.email = normEmail(f.email);
  seedSiteFromOnboarding(t);
  await store.saveTenant(t);
  await audit(id, OPS, "Edited clinic details");
  return t;
}

/**
 * BR-14/BR-63: approve, then add the clinic email as an owner login.
 * A new login (or one that never set a password) gets a 7-day setup link; an existing login just gains the clinic.
 */
export async function approveClinic(id: string, note: string, now = new Date()) {
  const t = await load(id);
  const blockers = blocking(onboardingChecks(t));
  if (blockers.length) fail(`Can't approve yet: ${blockers.map((b) => b.label).join(", ")}`);
  if (!emailOk(t.email)) fail("The clinic needs a valid email for its Studio login.");
  move(t, "approved");
  t.reviewedAt = now.toISOString();
  t.reviewNote = clean(note, 1000) || null;
  if (!t.domain.subdomain) t.domain.subdomain = await freeSubdomain(t.brandName || t.registeredName, t.area, t.id);
  await store.saveTenant(t);
  await audit(id, OPS, "Approved clinic");
  const r = await addLogin(id, t.email, "owner", now);
  await refreshSite(t);
  return r;
}

export async function requestChanges(id: string, note: string) {
  const t = await load(id);
  const n = clean(note, 1000);
  if (!n) fail("Write what the clinic needs to change."); // BR-12
  move(t, "changes_requested");
  t.reviewedAt = new Date().toISOString();
  t.reviewNote = n;
  await store.saveTenant(t);
  await audit(id, OPS, "Requested changes");
  return t;
}

export async function rejectClinic(id: string, note: string, now = new Date()) {
  const t = await load(id);
  move(t, "rejected");
  t.reviewedAt = now.toISOString();
  t.reviewNote = clean(note, 1000) || "Rejected";
  const old = t.domain.subdomain;
  t.domain.subdomain = "";
  await store.saveTenant(t);
  await holdReleased(old, t.id, now); // BR-58
  await audit(id, OPS, "Rejected clinic");
  return t;
}

export async function setSuspended(id: string, suspend: boolean) {
  const t = await load(id);
  move(t, suspend ? "suspended" : "approved");
  await store.saveTenant(t);
  await refreshSite(t);
  await audit(id, OPS, suspend ? "Suspended clinic (site shows 'not available', data kept)" : "Reinstated clinic");
  return t;
}

export async function savePlan(id: string, plan: Plan, carePlan: CarePlan, modules: Modules) {
  const t = await load(id);
  const before = JSON.stringify([t.plan, t.carePlan, t.modules]);
  t.plan = isPlan(plan) ? plan : "website";
  t.carePlan = (["none", "basic", "growth"] as const).includes(carePlan) ? carePlan : "none";
  // The Clinic plans include the clinic software.
  t.modules = { website: !!modules.website, tool: !!modules.tool || PLANS[t.plan].clinicSoftware, voice: !!modules.voice };
  if (JSON.stringify([t.plan, t.carePlan, t.modules]) === before) return t;
  await store.saveTenant(t);
  await refreshSite(t);
  const on = Object.entries(t.modules).filter(([, v]) => v).map(([k]) => k).join(", ") || "none";
  await audit(id, OPS, `Plan ${t.plan}, care plan ${t.carePlan}, modules: ${on}`);
  return t;
}

/** Subdomain and custom domain (Ops only, BR-5/BR-18). The old subdomain is held for 6 months (BR-58). */
export async function saveDomain(id: string, input: { subdomain: string; customDomain: string; customVerified: boolean }, now = new Date()) {
  const t = await load(id);
  const sub = input.subdomain.trim().toLowerCase();
  const subProblem = await subdomainProblem(sub, id, now);
  if (subProblem) fail(`Subdomain: ${subProblem}`);
  const custom = input.customDomain.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  if (custom && !/^([a-z0-9-]+\.)+[a-z]{2,}$/.test(custom)) fail("Custom domain looks wrong. Use e.g. www.clinic.in");
  if (custom.endsWith(".radana.in") || custom === "radana.in") fail("Use the subdomain box for radana.in addresses.");
  if (custom) {
    const other = await store.getTenantByDomain(custom);
    if (other && other.id !== id) fail("That domain is connected to another clinic."); // BR-16
  }
  const previous = { subdomain: t.domain.subdomain, customDomain: t.domain.customDomain };
  const changedCustom = custom !== t.domain.customDomain;
  t.domain.subdomain = sub;
  t.domain.customDomain = custom;
  let note = "";
  if (changedCustom) {
    t.domain.customVerified = false;
    if (custom) {
      const r = await vercelAddDomain(custom);
      t.domain.customVerified = r.verified;
      note = ` (${r.message})`;
    }
  } else {
    t.domain.customVerified = !!custom && input.customVerified;
  }
  try {
    await store.saveTenant(t);
  } catch (e) {
    if (e instanceof DuplicateError) fail("That subdomain or domain was just taken by another clinic.");
    throw e;
  }
  if (previous.subdomain && previous.subdomain !== sub) await holdReleased(previous.subdomain, id, now);
  await refreshSite(t, previous);
  await audit(id, OPS, `Address: ${sub}${custom ? ` and ${custom}${t.domain.customVerified ? " (verified)" : " (not verified)"}` : ""}${note}`);
  return t;
}

export async function publish(id: string) {
  const t = await load(id);
  const r = await publishDraft(t, "Ops");
  if (!r.ok) fail(r.error);
  await audit(id, OPS, `Published website version ${t.site.version}`);
  return t;
}

export async function takeOffline(id: string) {
  const t = await load(id);
  t.site.offline = true;
  await store.saveTenant(t);
  await refreshSite(t);
  await audit(id, OPS, "Took website offline");
  return t;
}

export async function restore(id: string, versionId: string) {
  const t = await load(id);
  if (!(await restoreVersion(t, versionId))) fail("Version not found.");
  await audit(id, OPS, "Copied an older version into the draft");
  return t;
}

/** A new private preview link; the old one stops working. The link is shown once. */
export async function newPreviewLink(id: string) {
  const t = await load(id);
  const token = rotatePreview(t);
  await store.saveTenant(t);
  await audit(id, OPS, "Created a new preview link (old one stopped working)");
  return { tenant: t, token };
}

// ---- Logins and memberships (BR-51 to BR-56, BR-63) ----

/** Adds a login to a clinic, creating the login if needed. Returns a setup link token when one was issued. */
export const OPS_ROLES = ["owner", "reception", "doctor", "staff"] as const;
export type OpsRole = (typeof OPS_ROLES)[number];

export async function addLogin(tenantId: string, rawEmail: string, role: OpsRole, now = new Date()) {
  const email = normEmail(rawEmail);
  if (!emailOk(email)) fail("Enter a valid email.");
  if (!OPS_ROLES.includes(role)) fail("Pick a role.");
  const t = await load(tenantId);
  // Reception and doctor screens are the clinic software (Pro and Advanced).
  if ((role === "reception" || role === "doctor") && !t.modules.tool) fail("Reception and doctor logins need the clinic software. Move the clinic to Pro or Advanced first.");
  let login = await store.getLoginByEmail(email);
  let created = false;
  if (!login) {
    try {
      login = await store.createLogin({ email, name: "", passwordHash: "", status: "active", failedAttempts: 0, lockedUntil: null, sessionVersion: 1, lastSignInAt: null });
      created = true;
    } catch (e) {
      if (!(e instanceof DuplicateError)) throw e;
      login = await store.getLoginByEmail(email);
    }
  }
  if (!login) fail("Couldn't create the login. Try again.");
  const existing = await store.getMembership(login!.id, tenantId);
  if (!existing) {
    try {
      await store.addMembership({ loginId: login!.id, tenantId, role });
    } catch (e) {
      if (!(e instanceof DuplicateError)) throw e;
    }
  }
  let token: string | null = null;
  if (!login!.passwordHash) {
    token = await issueLink(login!.id, "setup", now);
    await audit(tenantId, OPS, `Issued a Studio setup link for ${email}`);
  }
  await audit(tenantId, OPS, existing ? `${email} already had access` : `Gave ${email} ${role} access${created ? " (new login)" : ""}`);
  return { tenant: t, login: login!, created, token };
}

/** BR-15: a new link kills every earlier unused link for that login. */
export async function reissueLink(tenantId: string, loginId: string, now = new Date()) {
  const m = await store.getMembership(loginId, tenantId);
  if (!m) fail("That login doesn't belong to this clinic.");
  const login = await store.getLogin(loginId);
  if (!login) fail("Login not found.");
  await store.revokeLinks(loginId);
  const token = await issueLink(loginId, "setup", now);
  await audit(tenantId, OPS, `Reissued Studio link for ${login!.email} (earlier links stopped working)`);
  return { login: login!, token };
}

/** BR-54: access ends on the very next request (withClinic re-reads the membership each time). */
export async function removeLogin(tenantId: string, loginId: string) {
  const m = await store.getMembership(loginId, tenantId);
  if (!m) return;
  await store.removeMembership(m.id);
  const login = await store.getLogin(loginId);
  await audit(tenantId, OPS, `Removed ${login?.email ?? "a login"} from this clinic`);
}

export async function listClinicLogins(tenantId: string) {
  const ms = await store.listMembershipsForTenant(tenantId);
  const out = [];
  for (const m of ms) {
    const l = await store.getLogin(m.loginId);
    if (l) out.push({ membership: m, login: { id: l.id, email: l.email, hasPassword: !!l.passwordHash, lockedUntil: l.lockedUntil, lastSignInAt: l.lastSignInAt } });
  }
  return out;
}

// ---- Booking requests ----

export async function setBookingStatus(tenantId: string, bookingId: string, status: BookingStatus, actor: Actor = OPS) {
  const b = await store.getBooking(bookingId);
  if (!b || b.tenantId !== tenantId) fail("Booking request not found.");
  if (!canMoveBooking(b!.status, status)) fail(`A request can't go from "${b!.status}" to "${status}".`);
  if (b!.status === status) return;
  await store.setBookingStatus(bookingId, status);
  await audit(tenantId, actor, `Booking request ${bookingId}: ${b!.status} → ${status}`);
}

/** BR-46: erase one request at once. The log records the id only. */
export async function eraseBooking(tenantId: string, bookingId: string) {
  const b = await store.getBooking(bookingId);
  if (!b || b.tenantId !== tenantId) fail("Booking request not found.");
  await store.eraseBooking(bookingId);
  await audit(tenantId, OPS, `Erased booking request ${bookingId} at the patient's request`);
}

/** BR-65: find every request from one phone number across all clinics. */
export async function findPatient(rawPhone: string) {
  const phone = normalizePhone(rawPhone);
  if (!phone) fail("Enter a 10-digit Indian mobile number.");
  const list = await store.listBookingsByPhone(phone!);
  const clinics = await store.getTenantsByIds(Array.from(new Set(list.map((b) => b.tenantId))));
  const names = new Map(clinics.map((c) => [c.id, publicName(c)]));
  return { phone: phone!, bookings: list.map((b) => ({ ...b, clinicName: names.get(b.tenantId) ?? b.tenantId })) };
}

export async function erasePatient(rawPhone: string) {
  const { bookings } = await findPatient(rawPhone);
  for (const b of bookings) {
    await store.eraseBooking(b.id);
    await audit(b.tenantId, OPS, `Erased booking request ${b.id} at the patient's request`);
  }
  await audit(null, OPS, `Erased ${bookings.length} booking request(s) for one patient`);
  return bookings.length;
}

// ---- Reserved subdomains (BR-10) ----

export async function addReserved(word: string) {
  const w = word.trim().toLowerCase();
  if (!/^[a-z0-9-]{1,40}$/.test(w)) fail("Use lowercase letters, numbers and hyphens.");
  await store.addReservedWord(w);
  await audit(null, OPS, `Reserved subdomain word "${w}"`);
}

export async function removeReserved(word: string) {
  await store.removeReservedWord(word.trim().toLowerCase());
  await audit(null, OPS, `Released reserved word "${word.trim().toLowerCase()}"`);
}

// ---- Care checklists (BR-48, BR-67) ----

export const CARE_ITEMS = [
  ["seo", "Monthly SEO check done"],
  ["content", "Site content and timings still correct"],
  ["report", "Report sent to the clinic"],
] as const;

export const monthOf = (d: Date) => `${d.toISOString().slice(0, 7)}-01`;

export async function startCareCheck(tenantId: string, now = new Date()) {
  const t = await load(tenantId);
  if (t.carePlan !== "growth") fail("Only Growth clinics get a monthly checklist."); // BR-48
  const month = monthOf(now);
  const existing = (await store.listCareChecks({ tenantId })).find((c) => c.month === month);
  if (existing) return existing;
  try {
    const c = await store.createCareCheck({ tenantId, month, items: Object.fromEntries(CARE_ITEMS.map(([k]) => [k, false])), notes: "", status: "open", completedAt: null });
    await audit(tenantId, OPS, `Started care checklist for ${month.slice(0, 7)}`);
    return c;
  } catch (e) {
    if (e instanceof DuplicateError) return (await store.listCareChecks({ tenantId })).find((c) => c.month === month)!;
    throw e;
  }
}

export async function saveCareCheck(tenantId: string, checkId: string, items: Record<string, boolean>, notes: string, markDone: boolean, now = new Date()) {
  const c = (await store.listCareChecks({ tenantId })).find((x) => x.id === checkId);
  if (!c) fail("Checklist not found.");
  const tidy = Object.fromEntries(CARE_ITEMS.map(([k]) => [k, !!items[k]]));
  await store.updateCareCheck(checkId, {
    items: tidy,
    notes: clean(notes, 2000),
    status: markDone ? "done" : "open",
    completedAt: markDone ? c!.completedAt ?? now.toISOString() : null,
  });
  if (markDone && c!.status !== "done") await audit(tenantId, OPS, `Completed care checklist for ${c!.month.slice(0, 7)}`);
}

/** Open checklists whose month has passed (BR-67). */
export async function overdueCareChecks(now = new Date()) {
  return store.listCareChecks({ status: "open", monthBefore: monthOf(now) });
}

/** Growth clinics with no checklist for this month (PRD F3 "Care plan checklist"). */
export async function growthWithoutCheck(now = new Date()) {
  const growth = await store.listTenants({ carePlan: "growth" });
  const month = monthOf(now);
  const out: Tenant[] = [];
  for (const t of growth) {
    if (t.status !== "approved") continue;
    const cs = await store.listCareChecks({ tenantId: t.id });
    if (!cs.some((c) => c.month === month)) out.push(t);
  }
  return out;
}

export { MAPS_RE };

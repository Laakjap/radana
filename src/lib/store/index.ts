// Data access for Radana.
// - AALY (production and Vercel previews) when AALY_API_BASE and AALY_SERVER_KEY are set.
// - Otherwise an in-memory store, persisted to data/radana-dev.json for local
//   development (never on Vercel: its filesystem is read-only).
// Server-side only: the AALY server key must never reach the browser.
import type {
  Tenant, BookingRequest, BookingStatus, AuditEntry, Login, Membership, StudioLink,
  SiteVersion, CareCheck, SubdomainHold,
} from "../types";
import { memoryStore } from "./memory";
import { aalyStore } from "./aaly";

export interface TenantFilter {
  status?: Tenant["status"];
  plan?: Tenant["plan"];
  carePlan?: Tenant["carePlan"];
  search?: string; // start of a word in the clinic name
}

export interface Store {
  // Clinics (+ their site)
  listTenants(f?: TenantFilter): Promise<Tenant[]>;
  getTenant(id: string): Promise<Tenant | null>;
  getTenantsByIds(ids: string[]): Promise<Tenant[]>;
  getTenantBySlug(slug: string): Promise<Tenant | null>;
  getTenantByDomain(host: string): Promise<Tenant | null>;
  getTenantByOnboardingKeyHash(hash: string): Promise<Tenant | null>;
  getTenantByPreviewHash(hash: string): Promise<Tenant | null>;
  createTenant(t: Tenant): Promise<Tenant>; // assigns t.id
  saveTenant(t: Tenant): Promise<Tenant>;
  removeTenant(id: string): Promise<void>;

  // Published versions (last 20 kept per clinic)
  listVersions(tenantId: string): Promise<SiteVersion[]>;
  getVersion(id: string): Promise<SiteVersion | null>;
  addVersion(v: Omit<SiteVersion, "id">): Promise<SiteVersion>;

  // Booking requests
  addBooking(b: Omit<BookingRequest, "id" | "receivedAt">): Promise<BookingRequest>;
  getBooking(id: string): Promise<BookingRequest | null>;
  listBookings(f: { tenantId?: string; status?: BookingStatus }): Promise<BookingRequest[]>;
  listBookingsByPhone(phone: string): Promise<BookingRequest[]>;
  listBookingsReceivedBefore(iso: string, limit: number): Promise<BookingRequest[]>;
  setBookingStatus(id: string, status: BookingStatus): Promise<void>;
  eraseBooking(id: string): Promise<void>; // wipe personal fields, then remove

  // Activity log (append-only)
  addAudit(e: Omit<AuditEntry, "id" | "at">): Promise<void>;
  listAudit(f?: { tenantId?: string; actorLoginId?: string }): Promise<AuditEntry[]>;

  // Studio logins and memberships
  getLogin(id: string): Promise<Login | null>;
  getLoginByEmail(email: string): Promise<Login | null>;
  createLogin(l: Omit<Login, "id">): Promise<Login>;
  updateLogin(id: string, patch: Partial<Omit<Login, "id" | "email">>): Promise<Login>;
  incrementFailedAttempts(id: string): Promise<number>; // atomic, returns new count
  getMembership(loginId: string, tenantId: string): Promise<Membership | null>; // strongly consistent
  listMembershipsForLogin(loginId: string): Promise<Membership[]>;
  listMembershipsForTenant(tenantId: string): Promise<Membership[]>;
  addMembership(m: Omit<Membership, "id">): Promise<Membership>;
  removeMembership(id: string): Promise<void>;

  // Setup / reset links (only hashes stored)
  createLink(l: Omit<StudioLink, "id">): Promise<StudioLink>;
  getLinkByHash(hash: string): Promise<StudioLink | null>;
  markLinkUsed(id: string): Promise<boolean>; // false if it was no longer active
  revokeLinks(loginId: string, purpose?: StudioLink["purpose"]): Promise<void>;

  // Care plan checklists
  listCareChecks(f: { tenantId?: string; status?: CareCheck["status"]; monthBefore?: string }): Promise<CareCheck[]>;
  createCareCheck(c: Omit<CareCheck, "id">): Promise<CareCheck>;
  updateCareCheck(id: string, patch: Partial<Omit<CareCheck, "id" | "tenantId" | "month">>): Promise<CareCheck>;

  // Subdomains
  getHold(name: string): Promise<SubdomainHold | null>;
  upsertHold(h: Omit<SubdomainHold, "id">): Promise<void>;
  listReservedWords(): Promise<string[]>;
  addReservedWord(word: string): Promise<void>;
  removeReservedWord(word: string): Promise<void>;

  // Rate limits: atomically add one and return the new count
  hit(key: string): Promise<number>;

  // Email through AALY's notifications (template keys live in aaly/templates).
  // `secretData` is rendered but never stored (links, patient details: BR-50).
  sendEmail(template: string, to: string, data: Record<string, string>, secretData?: Record<string, string>): Promise<void>;

  // Small key/value state (e.g. when the clean-up last ran)
  getState<T = unknown>(key: string): Promise<T | null>;
  setState(key: string, value: unknown): Promise<void>;
}

export const usingAaly = () => !!(process.env.AALY_API_BASE && process.env.AALY_SERVER_KEY);

let _store: Store | null = null;
export function getStore(): Store {
  return (_store ??= usingAaly() ? aalyStore() : memoryStore({ persist: process.env.NODE_ENV !== "test" }));
}
/** For tests only. */
export function setStore(s: Store | null) {
  _store = s;
}

// Convenience proxy so call sites can keep writing `store.x(...)`.
export const store: Store = new Proxy({} as Store, {
  get: (_t, prop) => (getStore() as unknown as Record<string | symbol, unknown>)[prop],
});

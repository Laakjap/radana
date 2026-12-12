// In-memory store with the same rules as the AALY schema (unique keys, soft
// delete, sequential ids like CLN1, CLN2), so tests behave like production.
// Persisted to data/radana-dev.json for local development.
import fs from "fs";
import { DuplicateError } from "./errors";
import { checkEmailData } from "../email/templates";
import path from "path";
import type { Store, TenantFilter } from "./index";
import type {
  Tenant, BookingRequest, AuditEntry, Login, Membership, StudioLink, SiteVersion, CareCheck, SubdomainHold,
} from "../types";
import { normHost } from "../hosts";
import { emptyClinicDB, memoryClinicStore, type ClinicDB } from "../clinic/store-memory";

interface DB {
  seq: Record<string, number>;
  tenants: Tenant[];
  versions: SiteVersion[];
  bookings: (BookingRequest & { erasedAt?: string; deleted?: boolean })[];
  audit: AuditEntry[];
  logins: Login[];
  memberships: (Membership & { deleted?: boolean })[];
  links: StudioLink[];
  care: CareCheck[];
  holds: SubdomainHold[];
  reserved: string[];
  rate: Record<string, number>;
  state: Record<string, unknown>;
  outbox: { template: string; to: string; data: Record<string, string>; at: string }[];
  clinic: ClinicDB;
}

const DEFAULT_RESERVED = [
  "www", "app", "ops", "admin", "api", "mail", "studio", "demo", "help", "blog",
  "radana", "dantya", "sites", "preview", "static", "cdn", "test", "staging", "support", "status", "docs", "email",
];

const empty = (): DB => ({
  seq: {}, tenants: [], versions: [], bookings: [], audit: [], logins: [], memberships: [], links: [],
  care: [], holds: [], reserved: [...DEFAULT_RESERVED], rate: {}, state: {}, outbox: [], clinic: emptyClinicDB(),
});

export { DuplicateError };

const clone = <T>(x: T): T => structuredClone(x);
const words = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 1);

export function memoryStore(opts: { persist?: boolean } = {}): Store {
  const file = path.join(process.cwd(), "data", "radana-dev.json");
  let db: DB = empty();
  if (opts.persist && fs.existsSync(file)) {
    try { db = { ...empty(), ...JSON.parse(fs.readFileSync(file, "utf-8")) }; } catch { db = empty(); }
  }
  const save = () => {
    if (!opts.persist) return;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(db, null, 2));
  };
  const nextId = (key: string) => `${key}${(db.seq[key] = (db.seq[key] || 0) + 1)}`;
  const now = () => new Date().toISOString();
  let lastSecret: Record<string, string> | null = null;

  function checkTenantUnique(t: Tenant) {
    for (const o of db.tenants) {
      if (o.id === t.id) continue;
      if (t.domain.subdomain && o.domain.subdomain === t.domain.subdomain) throw new DuplicateError("subdomain");
      if (t.domain.customDomain && normHost(o.domain.customDomain || "") === normHost(t.domain.customDomain)) throw new DuplicateError("customDomain");
      if (t.site.previewTokenHash && o.site.previewTokenHash === t.site.previewTokenHash) throw new DuplicateError("previewTokenHash");
    }
  }

  const store: Store = {
    clinic: memoryClinicStore(() => (db.clinic ??= emptyClinicDB()), save, nextId),
    async listTenants(f: TenantFilter = {}) {
      let list = db.tenants;
      if (f.status) list = list.filter((t) => t.status === f.status);
      if (f.plan) list = list.filter((t) => t.plan === f.plan);
      if (f.carePlan) list = list.filter((t) => t.carePlan === f.carePlan);
      if (f.search) {
        const q = words(f.search);
        list = list.filter((t) => { const w = words(`${t.brandName} ${t.registeredName}`); return q.every((x) => w.some((y) => y.startsWith(x))); });
      }
      return clone([...list].reverse());
    },
    async getTenant(id) { return clone(db.tenants.find((t) => t.id === id) ?? null); },
    async getTenantsByIds(ids) { return clone(db.tenants.filter((t) => ids.includes(t.id))); },
    async getTenantBySlug(slug) { return clone(db.tenants.find((t) => t.domain.subdomain === slug) ?? null); },
    async getTenantByDomain(host) {
      const h = normHost(host);
      return clone(db.tenants.find((t) => t.domain.customDomain && normHost(t.domain.customDomain) === h) ?? null);
    },
    async getTenantByOnboardingKeyHash(hash) { return clone(db.tenants.find((t) => t.onboardingKeyHash === hash) ?? null); },
    async getTenantByPreviewHash(hash) { return clone(db.tenants.find((t) => t.site.previewTokenHash === hash) ?? null); },
    async createTenant(t) {
      const n = clone(t);
      n.id = nextId("CLN");
      n.createdAt = n.updatedAt = now();
      checkTenantUnique(n);
      db.tenants.push(n);
      save();
      return clone(n);
    },
    async saveTenant(t) {
      const i = db.tenants.findIndex((x) => x.id === t.id);
      if (i === -1) throw new Error("NOT_FOUND");
      const n = clone(t);
      n.updatedAt = now();
      checkTenantUnique(n);
      db.tenants[i] = n;
      save();
      return clone(n);
    },
    async removeTenant(id) { db.tenants = db.tenants.filter((t) => t.id !== id); save(); },

    async listVersions(tenantId) { return clone(db.versions.filter((v) => v.tenantId === tenantId).sort((a, b) => b.version - a.version)); },
    async getVersion(id) { return clone(db.versions.find((v) => v.id === id) ?? null); },
    async addVersion(v) {
      const n = { ...clone(v), id: nextId("SVR") };
      db.versions.push(n);
      const mine = db.versions.filter((x) => x.tenantId === v.tenantId).sort((a, b) => b.version - a.version);
      const drop = new Set(mine.slice(20).map((x) => x.id));
      db.versions = db.versions.filter((x) => !drop.has(x.id));
      save();
      return clone(n);
    },

    async addBooking(b) {
      const n: BookingRequest = { ...clone(b), id: nextId("BKR"), receivedAt: now() }; // server time only (BR-64)
      db.bookings.push(n);
      save();
      return clone(n);
    },
    async getBooking(id) { return clone(db.bookings.find((b) => b.id === id && !b.deleted) ?? null); },
    async listBookings(f) {
      return clone(db.bookings.filter((b) => !b.deleted && (!f.tenantId || b.tenantId === f.tenantId) && (!f.status || b.status === f.status)).reverse());
    },
    async listBookingsByPhone(phone) { return clone(db.bookings.filter((b) => !b.deleted && b.phone === phone)); },
    async listBookingsReceivedBefore(iso, limit) {
      return clone(db.bookings.filter((b) => !b.deleted && b.receivedAt < iso).slice(0, limit));
    },
    async setBookingStatus(id, status) {
      const b = db.bookings.find((x) => x.id === id && !x.deleted);
      if (!b) throw new Error("NOT_FOUND");
      b.status = status;
      save();
    },
    async eraseBooking(id) {
      const b = db.bookings.find((x) => x.id === id && !x.deleted);
      if (!b) return;
      Object.assign(b, { name: "", phone: "", need: "", preferredTime: "", message: "", erasedAt: now(), deleted: true });
      save();
    },

    async addAudit(e) { db.audit.push({ ...clone(e), id: nextId("ACT"), at: now() }); save(); },
    async listAudit(f = {}) {
      return clone(db.audit.filter((a) => (!f.tenantId || a.tenantId === f.tenantId) && (!f.actorLoginId || a.actorLoginId === f.actorLoginId)).reverse().slice(0, 200));
    },

    async getLogin(id) { return clone(db.logins.find((l) => l.id === id) ?? null); },
    async getLoginByEmail(email) { const e = email.trim().toLowerCase(); return clone(db.logins.find((l) => l.email === e) ?? null); },
    async createLogin(l) {
      const email = l.email.trim().toLowerCase();
      if (db.logins.some((x) => x.email === email)) throw new DuplicateError("email");
      const n = { ...clone(l), email, id: nextId("LGN") };
      db.logins.push(n);
      save();
      return clone(n);
    },
    async updateLogin(id, patch) {
      const l = db.logins.find((x) => x.id === id);
      if (!l) throw new Error("NOT_FOUND");
      Object.assign(l, clone(patch));
      save();
      return clone(l);
    },
    async incrementFailedAttempts(id) {
      const l = db.logins.find((x) => x.id === id);
      if (!l) throw new Error("NOT_FOUND");
      l.failedAttempts += 1;
      save();
      return l.failedAttempts;
    },
    async getMembership(loginId, tenantId) {
      return clone(db.memberships.find((m) => !m.deleted && m.loginId === loginId && m.tenantId === tenantId) ?? null);
    },
    async listMembershipsForLogin(loginId) { return clone(db.memberships.filter((m) => !m.deleted && m.loginId === loginId)); },
    async listMembershipsForTenant(tenantId) { return clone(db.memberships.filter((m) => !m.deleted && m.tenantId === tenantId)); },
    async addMembership(m) {
      if (db.memberships.some((x) => !x.deleted && x.loginId === m.loginId && x.tenantId === m.tenantId)) throw new DuplicateError("membershipKey");
      const n = { ...clone(m), id: nextId("MBR") };
      db.memberships.push(n);
      save();
      return clone(n);
    },
    async removeMembership(id) {
      const m = db.memberships.find((x) => x.id === id);
      if (m) m.deleted = true;
      save();
    },

    async createLink(l) {
      if (db.links.some((x) => x.tokenHash === l.tokenHash)) throw new DuplicateError("tokenHash");
      const n = { ...clone(l), id: nextId("SLK") };
      db.links.push(n);
      save();
      return clone(n);
    },
    async getLinkByHash(hash) { return clone(db.links.find((l) => l.tokenHash === hash) ?? null); },
    async markLinkUsed(id) {
      const l = db.links.find((x) => x.id === id);
      if (!l || l.status !== "active") return false;
      l.status = "used";
      l.usedAt = now();
      save();
      return true;
    },
    async revokeLinks(loginId, purpose) {
      for (const l of db.links) if (l.loginId === loginId && l.status === "active" && (!purpose || l.purpose === purpose)) l.status = "revoked";
      save();
    },

    async listCareChecks(f) {
      return clone(db.care.filter((c) => (!f.tenantId || c.tenantId === f.tenantId) && (!f.status || c.status === f.status) && (!f.monthBefore || c.month < f.monthBefore)).reverse());
    },
    async createCareCheck(c) {
      if (db.care.some((x) => x.tenantId === c.tenantId && x.month === c.month)) throw new DuplicateError("monthKey");
      const n = { ...clone(c), id: nextId("CCK") };
      db.care.push(n);
      save();
      return clone(n);
    },
    async updateCareCheck(id, patch) {
      const c = db.care.find((x) => x.id === id);
      if (!c) throw new Error("NOT_FOUND");
      Object.assign(c, clone(patch));
      save();
      return clone(c);
    },

    async getHold(name) { return clone(db.holds.find((h) => h.name === name) ?? null); },
    async upsertHold(h) {
      const i = db.holds.findIndex((x) => x.name === h.name);
      if (i === -1) db.holds.push({ ...clone(h), id: nextId("SDH") });
      else db.holds[i] = { ...db.holds[i], ...clone(h) };
      save();
    },
    async listReservedWords() { return [...db.reserved].sort(); },
    async addReservedWord(w) { if (!db.reserved.includes(w)) db.reserved.push(w); save(); },
    async removeReservedWord(w) { db.reserved = db.reserved.filter((x) => x !== w); save(); },

    async hit(key) { db.rate[key] = (db.rate[key] || 0) + 1; save(); return db.rate[key]; },

    async sendEmail(template, to, data, secretData) {
      checkEmailData(template, data, secretData); // only allowed fields, never patient details
      // Local development: nothing is sent. Secret data is printed to the dev console only, never stored.
      db.outbox.push({ template, to, data: clone(data), at: now() });
      if (secretData && process.env.NODE_ENV === "development") console.info(`[email ${template} -> ${to}]`, secretData);
      lastSecret = secretData ?? null;
      save();
    },

    async getState<T>(key: string) { return clone((db.state[key] as T) ?? null); },
    async setState(key, value) { db.state[key] = clone(value); save(); },
  };
  return Object.assign(store, {
    /** tests only */
    _debug: () => ({ db, lastSecret }),
    /** tests only: everything stored, and the emails recorded (same shape as the Postgres store) */
    _inspect: async () => ({ dump: JSON.stringify(db), outbox: clone(db.outbox) as Record<string, unknown>[] }),
  });
}

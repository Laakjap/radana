// AALY store: the production backend. Talks to the project's REST API with the
// server account's API key (AALY_SERVER_KEY). Field names match aaly/schema.json.
// Rules that must hold however a write arrives (server-only access, created
// dates, status moves, publish checks, cleaning) live in aaly/functions.
import type { Store, TenantFilter } from "./index";
import type {
  Tenant, BookingRequest, AuditEntry, Login, Membership, StudioLink, SiteVersion, CareCheck, SiteContent,
} from "../types";
import { DuplicateError } from "./errors";
import { checkEmailData } from "../email/templates";
import { normHost } from "../hosts";

type Rec = Record<string, unknown> & { id: string };
type List = { items: Rec[]; hasMore?: boolean; nextCursor?: string | null };

export class AalyError extends Error {
  constructor(public status: number, public code: string, message: string, public field?: string) {
    super(`${status} ${code}: ${message}`);
  }
}

function client() {
  const base = process.env.AALY_API_BASE!.replace(/\/$/, "");
  const key = process.env.AALY_SERVER_KEY!;
  async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
    });
    if (res.status === 204) return null as T;
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      if (res.status === 409 && json?.code === "DUPLICATE_VALUE") throw new DuplicateError(json.field || "unknown");
      throw new AalyError(res.status, json?.code || "HTTP_ERROR", json?.message || res.statusText, json?.field);
    }
    return json as T;
  }
  const q = (params: Record<string, string | number | undefined>) => {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") u.set(k, String(v));
    const s = u.toString();
    return s ? `?${s}` : "";
  };
  return {
    get: async (entity: string, id: string) => {
      try { return await call<Rec>("GET", `/${entity}/${encodeURIComponent(id)}`); } catch (e) {
        if (e instanceof AalyError && (e.status === 404 || e.code === "INVALID_FORMAT")) return null;
        throw e;
      }
    },
    list: async (entity: string, params: Record<string, string | number | undefined> = {}, max = 1000) => {
      const out: Rec[] = [];
      let cursor: string | undefined;
      do {
        const page = await call<List>("GET", `/${entity}${q({ ...params, limit: 200, cursor })}`);
        out.push(...page.items);
        cursor = page.hasMore && page.nextCursor ? page.nextCursor : undefined;
      } while (cursor && out.length < max);
      return out.slice(0, max);
    },
    first: async (entity: string, params: Record<string, string>) =>
      (await call<List>("GET", `/${entity}${q({ ...params, limit: 1 })}`)).items[0] ?? null,
    byIds: async (entity: string, ids: string[]) => {
      const out: Rec[] = [];
      for (let i = 0; i < ids.length; i += 200) {
        if (!ids.slice(i, i + 200).length) continue;
        out.push(...(await call<List>("GET", `/${entity}?id=${ids.slice(i, i + 200).join(",")}`)).items);
      }
      return out;
    },
    post: (entity: string, body: unknown) => call<Rec>("POST", `/${entity}`, body),
    patch: (entity: string, id: string, body: unknown) => call<Rec>("PATCH", `/${entity}/${id}`, body),
    del: (entity: string, id: string) => call<null>("DELETE", `/${entity}/${id}`),
  };
}

const ref = (id: string | null | undefined) => (id ? { id } : null);
const refId = (v: unknown) => (v && typeof v === "object" && "id" in v ? String((v as { id: string }).id) : "");
const str = (v: unknown) => (typeof v === "string" ? v : "");
const nul = (v: string) => (v ? v : null); // unique fields: never store "" (it would collide)

// ---- clinics + sites <-> Tenant ----
function clinicBody(t: Tenant) {
  return {
    registeredName: t.registeredName, brandName: t.brandName, phone: t.contactNumber, email: t.email.toLowerCase(),
    location: t.location, area: t.area, city: t.city, mapsLink: t.mapsLink, logoUrl: t.logoUrl,
    status: t.status, plan: t.plan, dantyaInterest: t.dantyaInterest, carePlan: t.carePlan,
    moduleWebsite: t.modules.website, moduleTool: t.modules.tool, moduleVoice: t.modules.voice,
    subdomain: nul(t.domain.subdomain), customDomain: nul(normHost(t.domain.customDomain || "")), domainVerified: t.domain.customVerified,
    source: t.source, submittedAt: t.submittedAt, reviewedAt: t.reviewedAt, reviewNote: t.reviewNote,
    onboardingKeyHash: t.onboardingKeyHash,
  };
}
function siteBody(t: Tenant) {
  const s = t.site;
  return {
    template: s.draft.template, draft: s.draft, published: s.published,
    liveState: s.offline ? "offline" : s.published ? "live" : "not_live",
    submitted: s.pendingReview, submittedAt: s.submittedAt, previewTokenHash: s.previewTokenHash,
    publishedAt: s.publishedAt, version: s.version, lastGeneratedAt: s.lastGeneratedAt,
  };
}
function toTenant(c: Rec, s: Rec | null): Tenant {
  return {
    id: c.id, status: c.status as Tenant["status"], createdAt: str(c._createdAt), updatedAt: str(c._updatedAt) || str(c._createdAt),
    registeredName: str(c.registeredName), brandName: str(c.brandName), contactNumber: str(c.phone), email: str(c.email),
    logoUrl: str(c.logoUrl), location: str(c.location), area: str(c.area), city: str(c.city), mapsLink: str(c.mapsLink),
    plan: (c.plan as Tenant["plan"]) || "core", dantyaInterest: c.dantyaInterest === true,
    carePlan: (c.carePlan as Tenant["carePlan"]) || "none",
    modules: { website: c.moduleWebsite !== false, tool: c.moduleTool === true, voice: c.moduleVoice === true },
    submittedAt: (c.submittedAt as string) ?? null, reviewedAt: (c.reviewedAt as string) ?? null, reviewNote: (c.reviewNote as string) ?? null,
    source: (c.source as Tenant["source"]) || "onboarding", onboardingKeyHash: str(c.onboardingKeyHash),
    domain: { subdomain: str(c.subdomain), customDomain: str(c.customDomain), customVerified: c.domainVerified === true },
    terms: { version: str(c.termsVersion), acceptedAt: (c.termsAcceptedAt as string) || null, acceptedBy: str(c.termsAcceptedBy) },
    site: {
      draft: (s?.draft as SiteContent) ?? (null as unknown as SiteContent), published: (s?.published as SiteContent) ?? null,
      pendingReview: s?.submitted === true, submittedAt: (s?.submittedAt as string) ?? null, offline: s?.liveState === "offline",
      previewTokenHash: str(s?.previewTokenHash), publishedAt: (s?.publishedAt as string) ?? null, version: Number(s?.version || 0),
      lastGeneratedAt: (s?.lastGeneratedAt as string) ?? null,
      // internal: which sites record holds this clinic's site
      ...(s ? { _siteId: s.id } : {}),
    } as Tenant["site"],
  };
}
const siteIdOf = (t: Tenant) => (t.site as unknown as { _siteId?: string })._siteId;

export function aalyStore(): Store {
  const api = client();

  async function withSites(clinics: Rec[]): Promise<Tenant[]> {
    if (!clinics.length) return [];
    const sites: Rec[] = [];
    for (let i = 0; i < clinics.length; i += 100) {
      sites.push(...(await api.list("sites", { "clinic[in]": clinics.slice(i, i + 100).map((c) => c.id).join(",") })));
    }
    const byClinic = new Map(sites.map((s) => [refId(s.clinic), s]));
    return clinics.map((c) => toTenant(c, byClinic.get(c.id) ?? null));
  }
  async function one(c: Rec | null) {
    if (!c) return null;
    const s = await api.first("sites", { "clinicKey[exact]": c.id });
    return toTenant(c, s);
  }

  const toBooking = (r: Rec): BookingRequest => ({
    id: r.id, tenantId: refId(r.clinic), receivedAt: str(r.receivedAt), name: str(r.name), phone: str(r.phone), need: str(r.need),
    preferredTime: str(r.preferredTime), message: str(r.message), mode: (r.mode as BookingRequest["mode"]) || "whatsapp",
    consent: r.consent === true, source: (r.source as BookingRequest["source"]) || "website", status: r.status as BookingRequest["status"],
  });
  const toLogin = (r: Rec): Login => ({
    id: r.id, email: str(r.email), name: str(r.name), passwordHash: str(r.passwordHash), status: (r.status as Login["status"]) || "active",
    failedAttempts: Number(r.failedAttempts || 0), lockedUntil: (r.lockedUntil as string) ?? null, sessionVersion: Number(r.sessionVersion || 0),
    lastSignInAt: (r.lastSignInAt as string) ?? null,
  });
  const toMembership = (r: Rec): Membership => ({ id: r.id, loginId: refId(r.login), tenantId: refId(r.clinic), role: r.role as Membership["role"] });
  const toLink = (r: Rec): StudioLink => ({
    id: r.id, loginId: refId(r.login), tokenHash: str(r.tokenHash), purpose: r.purpose as StudioLink["purpose"],
    status: r.status as StudioLink["status"], expiresAt: str(r.expiresAt), usedAt: (r.usedAt as string) ?? null,
  });
  const toCare = (r: Rec): CareCheck => ({
    id: r.id, tenantId: refId(r.clinic), month: str(r.month), items: (r.items as Record<string, boolean>) || {}, notes: str(r.notes),
    status: r.status as CareCheck["status"], completedAt: (r.completedAt as string) ?? null,
  });
  const toVersion = (r: Rec): SiteVersion => ({
    id: r.id, tenantId: refId(r.clinic), version: Number(r.version), publishedAt: str(r.publishedAt), publishedBy: str(r.publishedBy),
    content: r.content as SiteContent,
  });
  const toAudit = (r: Rec): AuditEntry => ({
    id: r.id, tenantId: refId(r.clinic) || null, at: str(r.at) || str(r._createdAt), actorType: r.actorType as AuditEntry["actorType"],
    actorLoginId: refId(r.actorLogin) || null, actorLabel: str(r.actorLabel), action: str(r.action),
    // `at` is set by the server-only Function; fall back to the record's own created time.

  });

  return {
    // Radana Clinic holds health records: only on Supabase (Mumbai), never on the AALY test backend.
    clinic: new Proxy({} as Store["clinic"], { get: () => async () => { throw new Error("Radana Clinic needs the Supabase store (STORE_BACKEND=supabase)."); } }),
    async listTenants(f: TenantFilter = {}) {
      const params: Record<string, string> = {};
      if (f.status) params.status = f.status;
      if (f.plan) params.plan = f.plan;
      if (f.carePlan) params.carePlan = f.carePlan;
      if (f.search) params.brandName = f.search;
      return withSites(await api.list("clinics", params));
    },
    async getTenant(id) { return one(await api.get("clinics", id)); },
    async getTenantsByIds(ids) { return withSites(await api.byIds("clinics", ids)); },
    async getTenantBySlug(slug) { return slug ? one(await api.first("clinics", { "subdomain[exact]": slug })) : null; },
    async getTenantByDomain(host) { const h = normHost(host); return h ? one(await api.first("clinics", { "customDomain[exact]": h })) : null; },
    async getTenantByOnboardingKeyHash(hash) { return one(await api.first("clinics", { "onboardingKeyHash[exact]": hash })); },
    async getTenantByPreviewHash(hash) {
      const s = await api.first("sites", { "previewTokenHash[exact]": hash });
      return s ? toTenant((await api.get("clinics", refId(s.clinic)))!, s) : null;
    },
    async createTenant(t) {
      const c = await api.post("clinics", clinicBody(t));
      const s = await api.post("sites", { clinic: ref(c.id), clinicKey: c.id, ...siteBody(t) });
      return toTenant(c, s);
    },
    async saveTenant(t) {
      const c = await api.patch("clinics", t.id, clinicBody(t));
      const sid = siteIdOf(t) || (await api.first("sites", { "clinicKey[exact]": t.id }))?.id;
      const s = sid ? await api.patch("sites", sid, siteBody(t)) : await api.post("sites", { clinic: ref(t.id), clinicKey: t.id, ...siteBody(t) });
      return toTenant(c, s);
    },
    async removeTenant(id) {
      // Free unique values before the soft delete (they stay reserved otherwise).
      await api.patch("clinics", id, { subdomain: `x-${id.toLowerCase()}`, customDomain: null, onboardingKeyHash: `x-${id}` });
      await api.del("clinics", id);
    },

    async listVersions(tenantId) { return (await api.list("site_versions", { clinic: tenantId })).map(toVersion).sort((a, b) => b.version - a.version); },
    async getVersion(id) { const r = await api.get("site_versions", id); return r ? toVersion(r) : null; },
    async addVersion(v) {
      const r = toVersion(await api.post("site_versions", { clinic: ref(v.tenantId), version: v.version, publishedAt: v.publishedAt, publishedBy: v.publishedBy, content: v.content }));
      const all = (await api.list("site_versions", { clinic: v.tenantId })).map(toVersion).sort((a, b) => b.version - a.version);
      for (const old of all.slice(20)) await api.del("site_versions", old.id);
      return r;
    },

    async addBooking(b) {
      // receivedAt is deliberately not sent: the AALY sanitize Function sets it (BR-64).
      return toBooking(await api.post("booking_requests", {
        clinic: ref(b.tenantId), name: b.name, phone: b.phone, need: b.need, preferredTime: b.preferredTime, message: b.message,
        mode: b.mode, consent: b.consent, source: b.source, status: b.status,
      }));
    },
    async getBooking(id) { const r = await api.get("booking_requests", id); return r ? toBooking(r) : null; },
    async listBookings(f) {
      const params: Record<string, string> = {};
      if (f.tenantId) params.clinic = f.tenantId;
      if (f.status) params.status = f.status;
      return (await api.list("booking_requests", params, 600)).map(toBooking);
    },
    async listBookingsByPhone(phone) { return (await api.list("booking_requests", { "phone[exact]": phone })).map(toBooking); },
    async listBookingsReceivedBefore(iso, limit) { return (await api.list("booking_requests", { "receivedAt[lt]": iso }, limit)).map(toBooking); },
    async setBookingStatus(id, status) { await api.patch("booking_requests", id, { status }); },
    async eraseBooking(id) {
      // AALY never purges a removed record, so wipe the personal fields first (BR-44).
      await api.patch("booking_requests", id, { name: "", phone: "", need: "", preferredTime: "", message: "", erasedAt: new Date().toISOString() });
      await api.del("booking_requests", id);
    },

    async addAudit(e) {
      await api.post("activity_log", {
        clinic: ref(e.tenantId), actorType: e.actorType, actorLogin: ref(e.actorLoginId), actorLabel: e.actorLabel, action: e.action,
      });
    },
    async listAudit(f = {}) {
      const params: Record<string, string> = {};
      if (f.tenantId) params.clinic = f.tenantId;
      if (f.actorLoginId) params.actorLogin = f.actorLoginId;
      return (await api.list("activity_log", params, 200)).map(toAudit);
    },

    async getLogin(id) { const r = await api.get("logins", id); return r ? toLogin(r) : null; },
    async getLoginByEmail(email) { const r = await api.first("logins", { "email[exact]": email.trim().toLowerCase() }); return r ? toLogin(r) : null; },
    async createLogin(l) { return toLogin(await api.post("logins", { ...l, email: l.email.trim().toLowerCase() })); },
    async updateLogin(id, patch) { return toLogin(await api.patch("logins", id, patch)); },
    async incrementFailedAttempts(id) { return Number((await api.patch("logins", id, { failedAttempts: { $increment: 1 } })).failedAttempts); },
    async getMembership(loginId, tenantId) {
      const r = await api.first("memberships", { "membershipKey[exact]": `${loginId}:${tenantId}` }); // strongly consistent
      return r ? toMembership(r) : null;
    },
    async listMembershipsForLogin(loginId) { return (await api.list("memberships", { login: loginId })).map(toMembership); },
    async listMembershipsForTenant(tenantId) { return (await api.list("memberships", { clinic: tenantId })).map(toMembership); },
    async addMembership(m) {
      return toMembership(await api.post("memberships", { login: ref(m.loginId), clinic: ref(m.tenantId), role: m.role, membershipKey: `${m.loginId}:${m.tenantId}` }));
    },
    async removeMembership(id) {
      await api.patch("memberships", id, { membershipKey: `x-${id}` }); // frees the pair for re-adding later
      await api.del("memberships", id);
    },

    async createLink(l) {
      return toLink(await api.post("studio_links", { login: ref(l.loginId), tokenHash: l.tokenHash, purpose: l.purpose, status: l.status, expiresAt: l.expiresAt, uses: 0 }));
    },
    async getLinkByHash(hash) { const r = await api.first("studio_links", { "tokenHash[exact]": hash }); return r ? toLink(r) : null; },
    async markLinkUsed(id) {
      try {
        // `uses` has max 1, so a second concurrent use fails atomically.
        await api.patch("studio_links", id, { uses: { $increment: 1 } });
      } catch (e) {
        if (e instanceof AalyError && e.code === "NUMBER_TOO_LARGE") return false;
        throw e;
      }
      await api.patch("studio_links", id, { status: "used", usedAt: new Date().toISOString() });
      return true;
    },
    async revokeLinks(loginId, purpose) {
      const params: Record<string, string> = { login: loginId, status: "active" };
      for (const r of await api.list("studio_links", params)) if (!purpose || r.purpose === purpose) await api.patch("studio_links", r.id, { status: "revoked", uses: 1 });
    },

    async listCareChecks(f) {
      const params: Record<string, string> = {};
      if (f.tenantId) params.clinic = f.tenantId;
      if (f.status) params.status = f.status;
      if (f.monthBefore) params["month[lt]"] = f.monthBefore;
      return (await api.list("care_checks", params)).map(toCare);
    },
    async createCareCheck(c) {
      return toCare(await api.post("care_checks", { clinic: ref(c.tenantId), month: c.month, monthKey: `${c.tenantId}:${c.month}`, items: c.items, notes: c.notes, status: c.status, completedAt: c.completedAt }));
    },
    async updateCareCheck(id, patch) { return toCare(await api.patch("care_checks", id, patch)); },

    async getHold(name) {
      const r = await api.first("subdomain_holds", { "name[exact]": name });
      return r ? { id: r.id, name: str(r.name), releasedAt: str(r.releasedAt), holdUntil: str(r.holdUntil), fromTenantId: refId(r.fromClinic) || null } : null;
    },
    async upsertHold(h) {
      await api.post("subdomain_holds?matchOn=name", [{ name: h.name, releasedAt: h.releasedAt, holdUntil: h.holdUntil, fromClinic: ref(h.fromTenantId) }]);
    },
    async listReservedWords() { return (await api.list("reserved_subdomains")).map((r) => str(r.word)).sort(); },
    async addReservedWord(word) { try { await api.post("reserved_subdomains", { word }); } catch (e) { if (!(e instanceof DuplicateError)) throw e; } },
    async removeReservedWord(word) {
      const r = await api.first("reserved_subdomains", { "word[exact]": word });
      if (r) { await api.patch("reserved_subdomains", r.id, { word: `x-${r.id}` }); await api.del("reserved_subdomains", r.id); }
    },

    async hit(key) {
      for (let attempt = 0; attempt < 2; attempt++) {
        const r = await api.first("rate_limits", { "key[exact]": key });
        if (r) return Number((await api.patch("rate_limits", r.id, { count: { $increment: 1 } })).count);
        try { return Number((await api.post("rate_limits", { key, count: 1 })).count); } catch (e) { if (!(e instanceof DuplicateError)) throw e; }
      }
      throw new Error("rate limit counter conflict");
    },

    async sendEmail(template, to, data, secretData) {
      checkEmailData(template, data, secretData); // only allowed fields, never patient details
      const r = await api.post("notifications", { template, to, data, ...(secretData ? { secretData } : {}) });
      if (r.status === "failed") console.error(`email ${template} failed: ${String(r.error)}`);
    },

    async getState<T>(key: string) { const r = await api.first("system_state", { "key[exact]": key }); return ((r?.value as T) ?? null); },
    async setState(key, value) { await api.post("system_state?matchOn=key", [{ key, value }]); },
  };
}

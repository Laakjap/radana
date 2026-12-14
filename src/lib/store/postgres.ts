// Supabase Postgres (Mumbai) store: the live backend for real clinics until
// AALY confirms an India data region, a DPA and true deletion.
// Same behaviour as the memory and AALY stores (tests run against all of them),
// plus real deletion: erased booking requests and removed memberships are gone.
// Connects with DATABASE_URL (Supabase's pooled connection string). Tables live
// in the "radana" schema, which Supabase's public API does not expose.
import postgres from "postgres";
import type { Store, TenantFilter } from "./index";
import type {
  Tenant, BookingRequest, AuditEntry, Login, Membership, StudioLink, SiteVersion, CareCheck, SiteContent,
} from "../types";
import { DuplicateError } from "./errors";
import { normHost } from "../hosts";
import { sendSmtp } from "../email/smtp";
import { postgresClinicStore } from "../clinic/store-postgres";
import { EXPECTED_TABLES, EXPECTED_COLUMNS, type Check } from "../health-schema";

type Sql = ReturnType<typeof postgres>;
type Row = Record<string, unknown>;

const iso = (v: unknown): string | null => (v == null ? null : new Date(v as string).toISOString());
const isoReq = (v: unknown) => iso(v) ?? "";
const str = (v: unknown) => (typeof v === "string" ? v : "");
const nul = (v: string | null | undefined) => (v ? v : null);
const words = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 1);

// Unique constraint -> the field name the rest of the app knows.
const UNIQUE: Record<string, string> = {
  clinics_subdomain_key: "subdomain",
  clinics_custom_domain_key: "customDomain",
  clinics_onboarding_key_hash_key: "onboardingKeyHash",
  sites_preview_token_hash_key: "previewTokenHash",
  sites_clinic_key: "clinicKey",
  logins_email_key: "email",
  memberships_login_clinic_key: "membershipKey",
  studio_links_token_hash_key: "tokenHash",
  care_checks_clinic_month_key: "monthKey",
  subdomain_holds_name_key: "name",
};

async function guard<T>(p: Promise<T>): Promise<T> {
  try {
    return await p;
  } catch (e) {
    const err = e as { code?: string; constraint_name?: string };
    if (err?.code === "23505") throw new DuplicateError(UNIQUE[err.constraint_name ?? ""] ?? err.constraint_name ?? "unknown");
    throw e;
  }
}

function toTenant(r: Row): Tenant {
  const s = (r.site as Row | null) ?? null;
  return {
    id: str(r.id), status: r.status as Tenant["status"], createdAt: isoReq(r.created_at), updatedAt: isoReq(r.updated_at),
    registeredName: str(r.registered_name), brandName: str(r.brand_name), contactNumber: str(r.phone), email: str(r.email),
    logoUrl: str(r.logo_url), location: str(r.location), area: str(r.area), city: str(r.city), mapsLink: str(r.maps_link),
    plan: r.plan as Tenant["plan"], dantyaInterest: r.dantya_interest === true, carePlan: r.care_plan as Tenant["carePlan"],
    modules: { website: r.module_website === true, tool: r.module_tool === true, voice: r.module_voice === true },
    submittedAt: iso(r.submitted_at), reviewedAt: iso(r.reviewed_at), reviewNote: (r.review_note as string) ?? null,
    source: r.source as Tenant["source"], onboardingKeyHash: str(r.onboarding_key_hash),
    domain: { subdomain: str(r.subdomain), customDomain: str(r.custom_domain), customVerified: r.domain_verified === true },
    terms: { version: str(r.terms_version), acceptedAt: iso(r.terms_accepted_at), acceptedBy: str(r.terms_accepted_by) },
    site: {
      draft: (s?.draft as SiteContent) ?? (null as unknown as SiteContent),
      published: (s?.published as SiteContent) ?? null,
      pendingReview: s?.submitted === true,
      submittedAt: iso(s?.submitted_at),
      offline: s?.live_state === "offline",
      previewTokenHash: str(s?.preview_token_hash),
      publishedAt: iso(s?.published_at),
      version: Number(s?.version ?? 0),
      lastGeneratedAt: iso(s?.last_generated_at),
    },
  };
}

function clinicCols(t: Tenant) {
  return {
    registered_name: t.registeredName, brand_name: t.brandName, phone: t.contactNumber, email: t.email.trim().toLowerCase(),
    location: t.location, area: t.area, city: t.city, maps_link: t.mapsLink, logo_url: t.logoUrl,
    status: t.status, plan: t.plan, dantya_interest: t.dantyaInterest, care_plan: t.carePlan,
    module_website: t.modules.website, module_tool: t.modules.tool, module_voice: t.modules.voice,
    subdomain: nul(t.domain.subdomain), custom_domain: nul((t.domain.customDomain || "").trim().toLowerCase()), domain_verified: t.domain.customVerified,
    source: t.source, submitted_at: t.submittedAt, reviewed_at: t.reviewedAt, review_note: t.reviewNote,
    onboarding_key_hash: t.onboardingKeyHash,
    terms_version: t.terms?.version ?? "", terms_accepted_at: t.terms?.acceptedAt ?? null, terms_accepted_by: t.terms?.acceptedBy ?? "",
  };
}

const toBooking = (r: Row): BookingRequest => ({
  id: str(r.id), tenantId: str(r.clinic_id), receivedAt: isoReq(r.received_at), name: str(r.name), phone: str(r.phone),
  need: str(r.need), preferredTime: str(r.preferred_time), message: str(r.message), mode: r.mode as BookingRequest["mode"],
  consent: r.consent === true, source: r.source as BookingRequest["source"], status: r.status as BookingRequest["status"],
});
const toLogin = (r: Row): Login => ({
  id: str(r.id), email: str(r.email), name: str(r.name), passwordHash: str(r.password_hash), status: r.status as Login["status"],
  failedAttempts: Number(r.failed_attempts), lockedUntil: iso(r.locked_until), sessionVersion: Number(r.session_version),
  lastSignInAt: iso(r.last_sign_in_at),
});
const toMembership = (r: Row): Membership => ({ id: str(r.id), loginId: str(r.login_id), tenantId: str(r.clinic_id), role: r.role as Membership["role"] });
const toLink = (r: Row): StudioLink => ({
  id: str(r.id), loginId: str(r.login_id), tokenHash: str(r.token_hash), purpose: r.purpose as StudioLink["purpose"],
  status: r.status as StudioLink["status"], expiresAt: isoReq(r.expires_at), usedAt: iso(r.used_at),
});
const toCare = (r: Row): CareCheck => ({
  id: str(r.id), tenantId: str(r.clinic_id), month: str(r.month), items: (r.items as Record<string, boolean>) ?? {},
  notes: str(r.notes), status: r.status as CareCheck["status"], completedAt: iso(r.completed_at),
});
const toVersion = (r: Row): SiteVersion => ({
  id: str(r.id), tenantId: str(r.clinic_id), version: Number(r.version), publishedAt: isoReq(r.published_at),
  publishedBy: str(r.published_by), content: r.content as SiteContent,
});
const toAudit = (r: Row): AuditEntry => ({
  id: str(r.id), tenantId: (r.clinic_id as string) ?? null, at: isoReq(r.at), actorType: r.actor_type as AuditEntry["actorType"],
  actorLoginId: (r.actor_login_id as string) ?? null, actorLabel: str(r.actor_label), action: str(r.action),
});

// Login fields the app may change, camelCase -> column.
const LOGIN_COLS: Record<string, string> = {
  name: "name", passwordHash: "password_hash", status: "status", failedAttempts: "failed_attempts",
  lockedUntil: "locked_until", sessionVersion: "session_version", lastSignInAt: "last_sign_in_at",
};
const CARE_COLS: Record<string, string> = { items: "items", notes: "notes", status: "status", completedAt: "completed_at" };

export function postgresStore(url = process.env.DATABASE_URL || ""): Store & { pruneRateLimits(beforeIso: string): Promise<number>; _end(): Promise<void>; _inspect(): Promise<{ dump: string; outbox: Row[] }>; _health(): Promise<Check[]> } {
  if (!url) throw new Error("DATABASE_URL is not set");
  const sql: Sql = postgres(url, {
    prepare: false, // Supabase's pooler (transaction mode) doesn't keep prepared statements
    max: Number(process.env.DATABASE_POOL_MAX || 5),
    idle_timeout: 20,
    // Fail fast instead of hanging until Vercel's 5-minute limit: a page then shows a clear error in seconds.
    connect_timeout: 10, // seconds to open a connection
    queue_timeout: 15, // seconds a query may wait for a free connection
    query_timeout: 20, // seconds a query may run before it's cancelled
    // One query at a time per connection. postgres.js otherwise sends several queries down one
    // connection at once ("pipelining"); Supabase's pooler in transaction mode can lose the
    // replies, and the query then hangs. This hung the owner overview, which asks for ten
    // things at once (14 Dec). The pool (max) still runs up to five queries side by side.
    max_pipeline: 1,
    // Every query names the "radana" schema itself: Supabase's pooler may not pass on search_path.
    onnotice: () => {},
  });

  const TENANT_SELECT = () => sql`select c.*, to_jsonb(s.*) as site from radana.clinics c left join radana.sites s on s.clinic_id = c.id`;
  const json = (v: unknown) => sql.json(v as Parameters<typeof sql.json>[0]);

  async function oneTenant(where: postgres.PendingQuery<postgres.Row[]>) {
    const rows = await sql`${TENANT_SELECT()} where ${where} limit 1`;
    return rows[0] ? toTenant(rows[0]) : null;
  }
  function siteCols(t: Tenant) {
    const s = t.site;
    return {
      template: s.draft?.template ?? "classic", draft: json(s.draft), published: s.published ? json(s.published) : null,
      live_state: s.offline ? "offline" : s.published ? "live" : "not_live", submitted: s.pendingReview, submitted_at: s.submittedAt,
      preview_token_hash: nul(s.previewTokenHash), published_at: s.publishedAt, version: s.version, last_generated_at: s.lastGeneratedAt,
    };
  }

  const store: Store = {
    clinic: postgresClinicStore(sql),
    async listTenants(f: TenantFilter = {}) {
      const ws = f.search ? words(f.search) : [];
      const rows = await sql`${TENANT_SELECT()} where true
        ${f.status ? sql`and c.status = ${f.status}` : sql``}
        ${f.plan ? sql`and c.plan = ${f.plan}` : sql``}
        ${f.carePlan ? sql`and c.care_plan = ${f.carePlan}` : sql``}
        ${ws.reduce((acc, w) => sql`${acc} and (c.brand_name || ' ' || c.registered_name) ~* ${"\\m" + w}`, sql``)}
        order by c.created_at desc, c.id desc`;
      return rows.map(toTenant);
    },
    async getTenant(id) { return oneTenant(sql`c.id = ${id}`); },
    async getTenantsByIds(ids) {
      if (!ids.length) return [];
      return (await sql`${TENANT_SELECT()} where c.id in ${sql(ids)} order by c.created_at`).map(toTenant);
    },
    async getTenantBySlug(slug) { return slug ? oneTenant(sql`c.subdomain = ${slug}`) : null; },
    async getTenantByDomain(host) { const h = normHost(host); return h ? oneTenant(sql`regexp_replace(c.custom_domain, '^www\\.', '') = ${h}`) : null; },
    async getTenantByOnboardingKeyHash(hash) { return hash ? oneTenant(sql`c.onboarding_key_hash = ${hash}`) : null; },
    async getTenantByPreviewHash(hash) { return hash ? oneTenant(sql`s.preview_token_hash = ${hash}`) : null; },
    async createTenant(t) {
      const id = await guard(sql.begin(async (tx) => {
        const [c] = await tx`insert into radana.clinics ${tx(clinicCols(t))} returning id`;
        await tx`insert into radana.sites ${tx({ clinic_id: c.id, ...siteCols(t) })}`;
        return c.id as string;
      }));
      return (await store.getTenant(id))!;
    },
    async saveTenant(t) {
      await guard(sql.begin(async (tx) => {
        const r = await tx`update radana.clinics set ${tx(clinicCols(t))} where id = ${t.id} returning id`;
        if (!r.length) throw new Error("NOT_FOUND");
        await tx`insert into radana.sites ${tx({ clinic_id: t.id, ...siteCols(t) })}
          on conflict (clinic_id) do update set ${tx(siteCols(t))}`;
      }));
      return (await store.getTenant(t.id))!;
    },
    async removeTenant(id) { await sql`delete from radana.clinics where id = ${id}`; },

    async listVersions(tenantId) {
      return (await sql`select * from radana.site_versions where clinic_id = ${tenantId} order by version desc`).map(toVersion);
    },
    async getVersion(id) { const [r] = await sql`select * from radana.site_versions where id = ${id}`; return r ? toVersion(r) : null; },
    async addVersion(v) {
      return sql.begin(async (tx) => {
        const [r] = await tx`insert into radana.site_versions ${tx({ clinic_id: v.tenantId, version: v.version, published_at: v.publishedAt, published_by: v.publishedBy, content: json(v.content) })} returning *`;
        await tx`delete from radana.site_versions where clinic_id = ${v.tenantId} and id not in (
          select id from radana.site_versions where clinic_id = ${v.tenantId} order by version desc limit 20)`;
        return toVersion(r);
      });
    },

    async addBooking(b) {
      // received_at is our server's clock (BR-64); the database refuses later changes to it.
      const [r] = await sql`insert into radana.booking_requests ${sql({
        clinic_id: b.tenantId, received_at: new Date().toISOString(), status: "new", mode: b.mode, name: b.name, phone: b.phone,
        need: b.need, preferred_time: b.preferredTime, message: b.message, consent: b.consent, source: b.source,
      })} returning *`;
      return toBooking(r);
    },
    async getBooking(id) { const [r] = await sql`select * from radana.booking_requests where id = ${id}`; return r ? toBooking(r) : null; },
    async listBookings(f) {
      return (await sql`select * from radana.booking_requests where true
        ${f.tenantId ? sql`and clinic_id = ${f.tenantId}` : sql``}
        ${f.status ? sql`and status = ${f.status}` : sql``}
        order by received_at desc, id desc limit 600`).map(toBooking);
    },
    async listBookingsByPhone(phone) { return (await sql`select * from radana.booking_requests where phone = ${phone} order by received_at`).map(toBooking); },
    async listBookingsReceivedBefore(isoTime, limit) {
      return (await sql`select * from radana.booking_requests where received_at < ${isoTime} order by received_at limit ${limit}`).map(toBooking);
    },
    async setBookingStatus(id, status) {
      const r = await sql`update radana.booking_requests set status = ${status} where id = ${id} returning id`;
      if (!r.length) throw new Error("NOT_FOUND");
    },
    async eraseBooking(id) { await sql`delete from radana.booking_requests where id = ${id}`; }, // real deletion

    async addAudit(e) {
      await sql`insert into radana.activity_log ${sql({ clinic_id: e.tenantId, actor_type: e.actorType, actor_login_id: e.actorLoginId, actor_label: e.actorLabel, action: e.action })}`;
    },
    async listAudit(f = {}) {
      return (await sql`select * from radana.activity_log where true
        ${f.tenantId ? sql`and clinic_id = ${f.tenantId}` : sql``}
        ${f.actorLoginId ? sql`and actor_login_id = ${f.actorLoginId}` : sql``}
        order by at desc, id desc limit 200`).map(toAudit);
    },

    async getLogin(id) { const [r] = await sql`select * from radana.logins where id = ${id}`; return r ? toLogin(r) : null; },
    async getLoginByEmail(email) {
      const [r] = await sql`select * from radana.logins where email = ${email.trim().toLowerCase()}`;
      return r ? toLogin(r) : null;
    },
    async createLogin(l) {
      const [r] = await guard(sql`insert into radana.logins ${sql({
        email: l.email.trim().toLowerCase(), name: l.name, password_hash: l.passwordHash, status: l.status, failed_attempts: l.failedAttempts,
        locked_until: l.lockedUntil, session_version: l.sessionVersion, last_sign_in_at: l.lastSignInAt,
      })} returning *`);
      return toLogin(r);
    },
    async updateLogin(id, patch) {
      const cols: Row = {};
      for (const [k, v] of Object.entries(patch)) if (LOGIN_COLS[k]) cols[LOGIN_COLS[k]] = v;
      const rows = Object.keys(cols).length
        ? await sql`update radana.logins set ${sql(cols)} where id = ${id} returning *`
        : await sql`select * from radana.logins where id = ${id}`;
      if (!rows.length) throw new Error("NOT_FOUND");
      return toLogin(rows[0]);
    },
    async incrementFailedAttempts(id) {
      const [r] = await sql`update radana.logins set failed_attempts = failed_attempts + 1 where id = ${id} returning failed_attempts`;
      if (!r) throw new Error("NOT_FOUND");
      return Number(r.failed_attempts);
    },
    async getMembership(loginId, tenantId) {
      const [r] = await sql`select * from radana.memberships where login_id = ${loginId} and clinic_id = ${tenantId}`;
      return r ? toMembership(r) : null;
    },
    async listMembershipsForLogin(loginId) { return (await sql`select * from radana.memberships where login_id = ${loginId} order by id`).map(toMembership); },
    async listMembershipsForTenant(tenantId) { return (await sql`select * from radana.memberships where clinic_id = ${tenantId} order by id`).map(toMembership); },
    async addMembership(m) {
      const [r] = await guard(sql`insert into radana.memberships ${sql({ login_id: m.loginId, clinic_id: m.tenantId, role: m.role })} returning *`);
      return toMembership(r);
    },
    async removeMembership(id) { await sql`delete from radana.memberships where id = ${id}`; },

    async createLink(l) {
      const [r] = await guard(sql`insert into radana.studio_links ${sql({ login_id: l.loginId, token_hash: l.tokenHash, purpose: l.purpose, status: l.status, expires_at: l.expiresAt, used_at: l.usedAt })} returning *`);
      return toLink(r);
    },
    async getLinkByHash(hash) { const [r] = await sql`select * from radana.studio_links where token_hash = ${hash}`; return r ? toLink(r) : null; },
    async markLinkUsed(id) {
      // Atomic: only one request can move a link from active to used.
      const r = await sql`update radana.studio_links set status = 'used', used_at = now() where id = ${id} and status = 'active' returning id`;
      return r.length === 1;
    },
    async revokeLinks(loginId, purpose) {
      await sql`update radana.studio_links set status = 'revoked' where login_id = ${loginId} and status = 'active'
        ${purpose ? sql`and purpose = ${purpose}` : sql``}`;
    },

    async listCareChecks(f) {
      return (await sql`select id, clinic_id, to_char(month, 'YYYY-MM-DD') as month, items, notes, status, completed_at
        from radana.care_checks where true
        ${f.tenantId ? sql`and clinic_id = ${f.tenantId}` : sql``}
        ${f.status ? sql`and status = ${f.status}` : sql``}
        ${f.monthBefore ? sql`and month < ${f.monthBefore}::date` : sql``}
        order by month desc, id desc`).map(toCare);
    },
    async createCareCheck(c) {
      const [r] = await guard(sql`insert into radana.care_checks ${sql({ clinic_id: c.tenantId, month: c.month, items: json(c.items), notes: c.notes, status: c.status, completed_at: c.completedAt })}
        returning id, clinic_id, to_char(month, 'YYYY-MM-DD') as month, items, notes, status, completed_at`);
      return toCare(r);
    },
    async updateCareCheck(id, patch) {
      const cols: Row = {};
      for (const [k, v] of Object.entries(patch)) if (CARE_COLS[k]) cols[CARE_COLS[k]] = k === "items" ? json(v) : v;
      const [r] = await sql`update radana.care_checks set ${sql(cols)} where id = ${id}
        returning id, clinic_id, to_char(month, 'YYYY-MM-DD') as month, items, notes, status, completed_at`;
      if (!r) throw new Error("NOT_FOUND");
      return toCare(r);
    },

    async getHold(name) {
      const [r] = await sql`select * from radana.subdomain_holds where name = ${name}`;
      return r ? { id: str(r.id), name: str(r.name), releasedAt: isoReq(r.released_at), holdUntil: isoReq(r.hold_until), fromTenantId: (r.from_clinic_id as string) ?? null } : null;
    },
    async upsertHold(h) {
      await sql`insert into radana.subdomain_holds ${sql({ name: h.name, released_at: h.releasedAt, hold_until: h.holdUntil, from_clinic_id: h.fromTenantId })}
        on conflict (name) do update set released_at = excluded.released_at, hold_until = excluded.hold_until, from_clinic_id = excluded.from_clinic_id`;
    },
    async listReservedWords() { return (await sql`select word from radana.reserved_subdomains order by word`).map((r) => str(r.word)); },
    async addReservedWord(w) { await sql`insert into radana.reserved_subdomains (word) values (${w}) on conflict do nothing`; },
    async removeReservedWord(w) { await sql`delete from radana.reserved_subdomains where word = ${w}`; },

    async hit(key) {
      const [r] = await sql`insert into radana.rate_limits (key, count) values (${key}, 1)
        on conflict (key) do update set count = rate_limits.count + 1, updated_at = now() returning count`;
      return Number(r.count);
    },

    async sendEmail(template, to, data, secretData) {
      const r = await sendSmtp(template, to, data, secretData);
      // Only the template, recipient and non-personal data are logged; never secretData (BR-50).
      await sql`insert into radana.email_log ${sql({ template, to_address: to, data: json(data), status: r.status, error: r.error })}`;
      if (r.status === "failed") console.error(`email ${template} failed: ${r.error}`);
    },

    async getState<T>(key: string) { const [r] = await sql`select value from radana.system_state where key = ${key}`; return ((r?.value as T) ?? null); },
    async setState(key, value) {
      await sql`insert into radana.system_state (key, value) values (${key}, ${json(value)}) on conflict (key) do update set value = excluded.value`;
    },
  };

  return Object.assign(store, {
    /** Old rate-limit counters are useless after a day; the clean-up job prunes them. */
    async pruneRateLimits(beforeIso: string) {
      const r = await sql`delete from radana.rate_limits where updated_at < ${beforeIso}`;
      return r.count;
    },
    /** tests only */
    async _end() { await sql.end({ timeout: 5 }); },

    // System check (Ops → Settings): speed, tables, columns, the roles constraint, and anything stuck.
    async _health() {
      const out: Check[] = [];
      const t = Date.now();
      await sql`select 1`;
      const ms = Date.now() - t;
      out.push({ name: "Database speed", ok: ms < 1500, required: true, detail: `${ms} ms for a simple query${ms >= 1500 ? " · too slow: check Supabase's CPU and disk IO" : ""}` });
      const have = new Set((await sql`select table_name from information_schema.tables where table_schema = 'radana'`).map((r) => String(r.table_name)));
      const missing = EXPECTED_TABLES.filter((x) => !have.has(x));
      out.push({ name: "Tables", ok: !missing.length, required: true, detail: missing.length ? `Missing: ${missing.join(", ")} · run the SQL files in supabase/migrations` : `All ${EXPECTED_TABLES.length} present` });
      const cols = new Set((await sql`select table_name || '.' || column_name as c from information_schema.columns where table_schema = 'radana'`).map((r) => String(r.c)));
      const mc = EXPECTED_COLUMNS.map(([a, b]) => `${a}.${b}`).filter((c) => !cols.has(c));
      out.push({ name: "Columns", ok: !mc.length, required: true, detail: mc.length ? `Missing: ${mc.join(", ")}` : "All present" });
      const [role] = await sql`select pg_get_constraintdef(oid) as d from pg_constraint where conname = 'memberships_role_check'`;
      const rolesOk = !!role && /reception/.test(String(role.d)) && /doctor/.test(String(role.d));
      out.push({ name: "Login roles", ok: rolesOk, required: true, detail: rolesOk ? "Owner, reception, doctor, website-only" : "Reception and doctor roles not allowed yet · run 20261212000000_clinic_v1.sql" });
      const slowest: { name: string; ms: number }[] = [];
      for (const tbl of EXPECTED_TABLES.filter((x) => have.has(x))) {
        const s0 = Date.now();
        await sql`select 1 from ${sql("radana." + tbl)} limit 1`;
        slowest.push({ name: tbl, ms: Date.now() - s0 });
      }
      const worst = slowest.sort((a, b) => b.ms - a.ms)[0];
      out.push({ name: "Reading every table", ok: !worst || worst.ms < 1500, required: true, detail: worst ? `Slowest: ${worst.name} ${worst.ms} ms` : "No tables" });
      // Parameters travel separately (no prepare), so query text holds $1, never patient data.
      const stuck = await sql`select usename as who, state, coalesce(wait_event_type || '/' || wait_event, '') as wait,
        extract(epoch from now() - coalesce(xact_start, query_start))::int as secs, left(regexp_replace(query, '\\s+', ' ', 'g'), 70) as q
        from pg_stat_activity where datname = current_database() and state <> 'idle' and pid <> pg_backend_pid()
        and backend_type = 'client backend' and now() - coalesce(xact_start, query_start) > interval '30 seconds'
        order by secs desc limit 3`;
      out.push({ name: "Stuck queries", ok: stuck.length === 0, required: true, detail: stuck.length ? stuck.map((r) => `${r.secs}s ${r.state}${r.wait ? ` (${r.wait})` : ""}: ${r.q}`).join(" · ") : "None" });
      return out;
    },
    /** tests only: everything stored, to prove secrets and patient details are not */
    async _inspect() {
      const tables = await sql`select tablename from pg_tables where schemaname = 'radana'`;
      const all: Row = {};
      for (const t of tables) all[t.tablename] = await sql`select * from ${sql("radana")}.${sql(t.tablename as string)}`;
      const outbox = (await sql`select template, to_address as "to", data from radana.email_log order by at`) as unknown as Row[];
      return { dump: JSON.stringify(all), outbox };
    },
  });
}

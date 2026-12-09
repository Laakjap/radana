// Supabase store. Schema: supabase/schema.sql.
// Tenants are stored as one JSONB document per clinic, with slug and custom
// domain pulled out into indexed columns for fast host lookups.
// Server-side only: uses the service role key, never sent to the browser.
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import type { Store } from "./index";
import type { Tenant, BookingRequest, AuditEntry } from "../types";

const normHost = (h: string) => h.toLowerCase().replace(/^www\./, "").replace(/:\d+$/, "");

export function supabaseStore(): Store {
  let client: SupabaseClient | null = null;
  const db = () =>
    (client ??= createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
      auth: { persistSession: false },
    }));

  const one = async (col: string, val: string) => {
    const { data, error } = await db().from("tenants").select("data").eq(col, val).maybeSingle();
    if (error) throw error;
    return (data?.data as Tenant) ?? null;
  };

  return {
    async listTenants() {
      const { data, error } = await db().from("tenants").select("data").order("updated_at", { ascending: false });
      if (error) throw error;
      return (data ?? []).map((r) => r.data as Tenant);
    },
    getTenant: (id) => one("id", id),
    getTenantBySlug: (slug) => one("slug", slug),
    getTenantByDomain: (host) => one("custom_domain", normHost(host)),
    getTenantByStudioToken: (token) => one("studio_token", token),
    async saveTenant(t) {
      t.updatedAt = new Date().toISOString();
      const { error } = await db().from("tenants").upsert({
        id: t.id,
        slug: t.domain.subdomain || null,
        custom_domain: t.domain.customDomain ? normHost(t.domain.customDomain) : null,
        studio_token: t.studioToken,
        status: t.status,
        data: t,
        updated_at: t.updatedAt,
      });
      if (error) throw error;
      return t;
    },
    async addBooking(b) {
      const { error } = await db().from("booking_requests").insert({ id: b.id, tenant_id: b.tenantId, created_at: b.createdAt, data: b });
      if (error) throw error;
    },
    async listBookings(tenantId) {
      const { data, error } = await db()
        .from("booking_requests")
        .select("data")
        .eq("tenant_id", tenantId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []).map((r) => r.data as BookingRequest);
    },
    async updateBooking(id, patch) {
      const { data } = await db().from("booking_requests").select("data").eq("id", id).maybeSingle();
      if (!data) return;
      await db().from("booking_requests").update({ data: { ...(data.data as BookingRequest), ...patch } }).eq("id", id);
    },
    async addAudit(e) {
      await db().from("audit_log").insert({ id: e.id, tenant_id: e.tenantId, at: e.at, actor: e.actor, action: e.action });
    },
    async listAudit(tenantId) {
      let q = db().from("audit_log").select("*").order("at", { ascending: false }).limit(200);
      if (tenantId) q = q.eq("tenant_id", tenantId);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []).map((r) => ({ id: r.id, tenantId: r.tenant_id, at: r.at, actor: r.actor, action: r.action }) as AuditEntry);
    },
  };
}

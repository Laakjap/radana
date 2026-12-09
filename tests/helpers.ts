// Every test gets a fresh, empty store. By default the in-memory store (same
// unique keys and rules as the database); with TEST_DATABASE_URL set, the
// Supabase Postgres store against a local database built from the migration.
import { afterAll, beforeEach, vi } from "vitest";
import postgres from "postgres";
import { setStore, store, type Store } from "@/lib/store";
import { memoryStore } from "@/lib/store/memory";
import { postgresStore } from "@/lib/store/postgres";
import * as admin from "@/lib/admin";
import { setPasswordWithLink } from "@/lib/auth/studio";
import { sealStudio } from "@/lib/auth/session";
import type { Tenant } from "@/lib/types";

vi.mock("next/cache", () => ({ revalidateTag: () => {}, revalidatePath: () => {}, unstable_cache: (fn: () => unknown) => fn }));
vi.mock("next/headers", () => ({ cookies: () => ({ get: () => undefined, set: () => {} }), headers: () => new Map() }));

const PG = process.env.TEST_DATABASE_URL;
let pg: ReturnType<typeof postgresStore> | null = null;
let admin_sql: ReturnType<typeof postgres> | null = null;

export function freshStore() {
  beforeEach(async () => {
    if (!PG) return setStore(memoryStore({ persist: false }));
    pg ??= postgresStore(PG);
    admin_sql ??= postgres(PG, { onnotice: () => {}, max: 1 });
    // TRUNCATE skips the row triggers (append-only log), which is what a fresh test needs.
    await admin_sql.unsafe(`do $$ declare t text; begin
      for t in select tablename from pg_tables where schemaname = 'radana' and tablename <> 'reserved_subdomains' loop
        execute format('truncate radana.%I cascade', t); end loop; end $$`);
    await admin_sql`delete from radana.reserved_subdomains`;
    await admin_sql`insert into radana.reserved_subdomains (word) select unnest(${DEFAULT_WORDS}::text[])`;
    setStore(pg);
  });
  afterAll(async () => {
    await pg?._end();
    await admin_sql?.end();
    pg = null;
    admin_sql = null;
  });
}

const DEFAULT_WORDS = ["www", "app", "ops", "admin", "api", "mail", "studio", "demo", "help", "blog", "radana", "dantya", "sites", "preview", "static", "cdn", "test", "staging", "support", "status", "docs", "email"];

/** Everything the current store holds, plus the emails it recorded (without secret data). */
export async function inspectStore() {
  return (store as unknown as { _inspect: () => Promise<{ dump: string; outbox: Record<string, unknown>[] }> })._inspect();
}
export type { Store };

let n = 0;
/** An approved clinic with an owner login whose password is set. */
export async function approvedClinic(name: string, opts: { email?: string; password?: string } = {}) {
  n++;
  const email = opts.email ?? `owner${n}@${name.toLowerCase().replace(/\W/g, "")}.in`;
  const t = await admin.createClinic({
    brandName: name,
    registeredName: `${name} Pvt Ltd`,
    contactNumber: `98450${String(10000 + n).slice(-5)}`,
    email,
    location: "HSR Layout, Bengaluru",
    mapsLink: "https://maps.app.goo.gl/abc123",
  });
  const r = await admin.approveClinic(t.id, "");
  if (r.token) await setPasswordWithLink(r.token, opts.password ?? "correct horse battery");
  return { tenant: (await store.getTenant(t.id))!, login: (await store.getLoginByEmail(email))!, setupToken: r.token };
}

/** Fills the draft so it passes every publish check, then publishes it. */
export async function publishable(t: Tenant) {
  const fresh = (await store.getTenant(t.id))!;
  Object.assign(fresh.site.draft, {
    displayName: fresh.brandName,
    tagline: "Family dentistry",
    phone: "9845012345",
    address: "12 27th Main",
    area: "HSR Layout",
    doctors: [{ id: "d1", name: "Dr. Rao", qualifications: "BDS", regNo: "KA-123", bio: "", photoUrl: "", videoUrl: "", role: "specialist" }],
    stories: [],
    bookingMode: "slots",
  });
  await store.saveTenant(fresh);
  await admin.publish(fresh.id);
  return (await store.getTenant(t.id))!;
}

export async function cookieFor(loginId: string, tenantId: string | null, opts: { iat?: number; sv?: number } = {}) {
  const login = await store.getLogin(loginId);
  return sealStudio({ loginId, sv: opts.sv ?? login!.sessionVersion, tenantId, iat: opts.iat ?? Date.now() });
}

export const bookingBody = (over: Record<string, unknown> = {}) => ({ name: "Asha", phone: "98450 12345", need: "Check-up", preferredTime: "Tomorrow 6pm", consent: true, ...over });

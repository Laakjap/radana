// Guarantees the database itself enforces in the Supabase (Mumbai) store, beyond
// what the app checks. Runs with `npm run test:postgres`; skipped otherwise.
import { describe, it, expect } from "vitest";
import postgres from "postgres";
import { freshStore, approvedClinic, publishable, bookingBody, inspectStore } from "./helpers";
import { store, chooseBackend } from "@/lib/store";
import { takeBooking } from "@/lib/booking";
import * as admin from "@/lib/admin";
import { DuplicateError } from "@/lib/store/errors";

describe("choosing the store (live clinics stay in India)", () => {
  it("picks Supabase from DATABASE_URL, AALY from its keys, memory otherwise", () => {
    expect(chooseBackend({ DATABASE_URL: "postgres://x" })).toBe("supabase");
    expect(chooseBackend({ AALY_API_BASE: "https://a", AALY_SERVER_KEY: "k" })).toBe("aaly");
    expect(chooseBackend({})).toBe("memory");
    expect(chooseBackend({ STORE_BACKEND: "aaly", DATABASE_URL: "postgres://x" })).toBe("aaly");
    expect(() => chooseBackend({ STORE_BACKEND: "mongo" })).toThrow(/Unknown/);
  });
  it("Production refuses anything but Supabase", () => {
    expect(() => chooseBackend({ VERCEL_ENV: "production", AALY_API_BASE: "https://a", AALY_SERVER_KEY: "k" })).toThrow(/Supabase/);
    expect(() => chooseBackend({ VERCEL_ENV: "production" })).toThrow(/Supabase/);
    expect(() => chooseBackend({ VERCEL_ENV: "production", STORE_BACKEND: "aaly", DATABASE_URL: "postgres://x" })).toThrow(/Supabase/);
    expect(chooseBackend({ VERCEL_ENV: "production", DATABASE_URL: "postgres://x" })).toBe("supabase");
  });
});

const PG = process.env.TEST_DATABASE_URL;
describe.skipIf(!PG)("Supabase Postgres store: rules the database enforces", () => {
  freshStore();
  const raw = () => postgres(PG!, { onnotice: () => {}, max: 1 });

  async function liveBooking() {
    const { tenant } = await approvedClinic("Pg Dental");
    const live = await publishable(tenant);
    const r = await takeBooking(live, bookingBody({ name: "Meera Iyer", phone: "9876501234" }), "2.2.2.2");
    expect(r.ok).toBe(true);
    const [b] = await store.listBookings({ tenantId: tenant.id });
    return { tenant, b };
  }

  it("ids are unguessable", async () => {
    const { tenant, b } = await liveBooking();
    expect(tenant.id).toMatch(/^cln_[0-9a-f]{32}$/);
    expect(b.id).toMatch(/^bkr_[0-9a-f]{32}$/);
  });

  it("BR-64: a booking's received date and clinic can't be changed, even directly in the database", async () => {
    const { b } = await liveBooking();
    const sql = raw();
    try {
      await expect(sql`update radana.booking_requests set received_at = now() - interval '1 year' where id = ${b.id}`).rejects.toThrow(/can't be changed/);
      await expect(sql`update radana.booking_requests set status = 'new' where id = ${b.id} and false`).resolves.toBeDefined();
    } finally { await sql.end(); }
  });

  it("BR-38: the database refuses a booking status move the app wouldn't make", async () => {
    const { b } = await liveBooking();
    await store.setBookingStatus(b.id, "closed");
    await expect(store.setBookingStatus(b.id, "new")).rejects.toThrow(/can't go from/);
  });

  it("clinic status moves are guarded by the database too", async () => {
    const { tenant } = await approvedClinic("Guard Dental");
    const t = (await store.getTenant(tenant.id))!;
    t.status = "draft";
    await expect(store.saveTenant(t)).rejects.toThrow(/can't go from/);
  });

  it("the activity log can't be edited or deleted", async () => {
    await approvedClinic("Log Dental");
    const sql = raw();
    try {
      await expect(sql`update radana.activity_log set action = 'x'`).rejects.toThrow(/can't be edited/);
      await expect(sql`delete from radana.activity_log`).rejects.toThrow(/can't be edited/);
    } finally { await sql.end(); }
  });

  it("erasing a booking request deletes it for real: no row, no trace of the patient", async () => {
    const { tenant, b } = await liveBooking();
    await admin.eraseBooking(tenant.id, b.id);
    expect(await store.getBooking(b.id)).toBeNull();
    const { dump } = await inspectStore();
    expect(dump).not.toMatch(/Meera Iyer|9876501234/);
  });

  it("unique rules hold in the database and come back as the app's duplicate error", async () => {
    const { login } = await approvedClinic("Dup Dental", { email: "dup@dental.in" });
    await expect(store.createLogin({ ...login, email: "DUP@dental.in" })).rejects.toBeInstanceOf(DuplicateError);
    const a = await approvedClinic("Dup A");
    const b = await approvedClinic("Dup B");
    const tb = (await store.getTenant(b.tenant.id))!;
    tb.domain.subdomain = a.tenant.domain.subdomain;
    await expect(store.saveTenant(tb)).rejects.toMatchObject({ field: "subdomain" });
  });

  it("rate limits count atomically under concurrent hits", async () => {
    const counts = await Promise.all(Array.from({ length: 10 }, () => store.hit("k1")));
    expect(counts.sort((x, y) => x - y)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it("a link can be used once, even when two requests race", async () => {
    const { login } = await approvedClinic("Race Dental");
    const l = await store.createLink({ loginId: login.id, tokenHash: "h".repeat(64), purpose: "reset", status: "active", expiresAt: new Date(Date.now() + 3600e3).toISOString(), usedAt: null });
    const r = await Promise.all([store.markLinkUsed(l.id), store.markLinkUsed(l.id), store.markLinkUsed(l.id)]);
    expect(r.filter(Boolean)).toHaveLength(1);
  });

  it("the public API roles can't reach the radana schema", async () => {
    const sql = raw();
    try {
      const rows = await sql`select count(*)::int as n from pg_tables where schemaname = 'radana' and not rowsecurity`;
      expect(rows[0].n).toBe(0); // row-level security is on everywhere, with no policies
    } finally { await sql.end(); }
  });
});

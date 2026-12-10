// BR-44 / BR-45: the daily clean-up.
import { describe, it, expect, vi, afterEach } from "vitest";
import { freshStore, approvedClinic, publishable, bookingBody } from "./helpers";
import { store } from "@/lib/store";
import { takeBooking } from "@/lib/booking";
import { runRetention, cleanupHealth, cronAuthorized, clockOverrideAllowed } from "@/lib/retention";
import { GET } from "@/app/api/cron/retention/route";

freshStore();
afterEach(() => vi.useRealTimers());

async function bookingAt(iso: string, ip: string) {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(iso));
  const { tenant } = await approvedClinic(`Ret ${ip}`);
  const live = await publishable(tenant);
  await takeBooking(live, bookingBody({ name: `Patient ${iso}` }), ip);
  vi.useRealTimers();
  return live;
}

describe("daily clean-up", () => {
  it("BR-44: erases requests 12 months after they arrive, keeps newer ones", async () => {
    await bookingAt("2026-01-10T10:00:00Z", "1.1.1.1");
    await bookingAt("2026-06-10T10:00:00Z", "2.2.2.2");
    const r = await runRetention(new Date("2027-01-11T00:00:00Z"));
    expect(r.erased).toBe(1);
    const left = await store.listBookings({});
    expect(left.map((b) => b.name)).toEqual(["Patient 2026-06-10T10:00:00Z"]);
  });

  it("BR-45: running it twice in a day changes nothing the second time", async () => {
    await bookingAt("2026-01-10T10:00:00Z", "1.1.1.1");
    const now = new Date("2027-02-01T00:00:00Z");
    expect((await runRetention(now)).erased).toBe(1);
    expect((await runRetention(now)).erased).toBe(0);
  });

  it("BR-45: only a caller with the Vercel secret may run it", async () => {
    expect(cronAuthorized(null)).toBe(false);
    expect(cronAuthorized("Bearer wrong")).toBe(false);
    expect(cronAuthorized(`Bearer ${process.env.CRON_SECRET}`)).toBe(true);
    const refused = await GET(new Request("https://radana.in/api/cron/retention"));
    expect(refused.status).toBe(401);
    const ok = await GET(new Request("https://radana.in/api/cron/retention", { headers: { authorization: `Bearer ${process.env.CRON_SECRET}` } }));
    expect(ok.status).toBe(200);
  });

  it("the test clock is refused in Production", async () => {
    const prev = process.env.VERCEL_ENV;
    process.env.VERCEL_ENV = "production";
    expect(clockOverrideAllowed()).toBe(false);
    const r = await GET(new Request("https://radana.in/api/cron/retention?now=2030-01-01", { headers: { authorization: `Bearer ${process.env.CRON_SECRET}` } }));
    expect(r.status).toBe(400);
    process.env.VERCEL_ENV = prev;
  });

  it("BR-45: Ops sees when it last ran, and a warning after 48 hours", async () => {
    expect((await cleanupHealth()).warning).toMatch(/never run/);
    await runRetention(new Date("2027-03-01T00:00:00Z"));
    expect((await cleanupHealth(new Date("2027-03-02T23:00:00Z"))).warning).toBeNull();
    expect((await cleanupHealth(new Date("2027-03-03T01:00:00Z"))).warning).toMatch(/49 hours/);
  });
});

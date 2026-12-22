// The shared free-slot finder: chairs, doctors, opening hours and the clock.
import { describe, it, expect } from "vitest";
import { freshStore, cookieFor } from "./helpers";
import { ensureDemo } from "@/lib/demo-mode";
import { store } from "@/lib/store";
import { withClinic } from "@/lib/auth/clinic-scope";
import { book, setStatus } from "@/lib/clinic/desk";
import { freeSlots } from "@/lib/clinic/slots";

freshStore();
const NOW = new Date("2026-12-22T03:00:00Z"); // Tue 8:30 am IST
const D = "2026-12-23";
const HOURS: [string, string][] = [["10:00", "13:30"], ["16:00", "20:30"]];
async function desk() {
  const { tenant, logins } = await ensureDemo(NOW);
  return { ctx: await withClinic(await cookieFor(logins.reception.id, tenant.id)), logins, chairs: await store.clinic.listChairs(tenant.id) };
}
const times = async (ctx: Awaited<ReturnType<typeof desk>>["ctx"], date = D, now = NOW) => (await freeSlots(ctx, date, { sessions: HOURS, now })).free.map((f) => f.time);

describe("free slots", () => {
  it("covers the whole day but only inside opening hours", async () => {
    const { ctx } = await desk();
    const t = await times(ctx);
    expect(t[0]).toBe("10:00");
    expect(t).toContain("13:00");
    expect(t).not.toContain("13:15");
    expect(t).not.toContain("14:00");
    expect(t.at(-1)).toBe("20:00");
  });
  it("needs a free doctor as well as a free chair, and frees up when cancelled", async () => {
    const { ctx, logins, chairs } = await desk();
    const at = (i: number, doctorLoginId: string) => book(ctx, { date: D, time: "11:00", minutes: 30, chairId: chairs[i].id, doctorLoginId, patient: { name: `P ${i}` } });
    await at(0, logins.doctor.id);
    expect(await times(ctx)).toContain("11:00");
    const second = await at(1, logins.owner.id);
    const t = await times(ctx); // third chair is free, but no doctor is
    expect(t).not.toContain("10:45");
    expect(t).not.toContain("11:15");
    expect(t).toContain("11:30");
    await setStatus(ctx, second.id, "cancelled");
    expect(await times(ctx)).toContain("11:00");
  });
  it("never offers the past", async () => {
    const { ctx } = await desk();
    expect((await times(ctx, "2026-12-22", new Date("2026-12-22T11:05:00Z")))[0]).toBe("16:45"); // 4:35 pm
    expect(await times(ctx, "2026-12-21")).toEqual([]);
  });
});

// Live demo mode: one shared demo clinic, entered per role, refreshed daily, with risky actions off.
import { describe, it, expect } from "vitest";
import { freshStore, approvedClinic, cookieFor } from "./helpers";
import { ensureDemo, isDemoTenant } from "@/lib/demo-mode";
import { store } from "@/lib/store";
import { withClinic } from "@/lib/auth/clinic-scope";
import * as staff from "@/lib/clinic/staff";
import { dayView, openRequests } from "@/lib/clinic/desk";
import { submitSite } from "@/lib/studio";

freshStore();

describe("demo mode", () => {
  it("builds one demo clinic with owner, reception and doctor, chairs, prices and today's patients", async () => {
    const now = new Date("2026-12-15T04:00:00Z");
    const { tenant, logins } = await ensureDemo(now);
    expect(tenant.plan).toBe("clinic_pro");
    expect(await isDemoTenant(tenant.id)).toBe(true);
    for (const [role, l] of Object.entries(logins)) expect((await store.getMembership(l.id, tenant.id))?.role).toBe(role);
    expect((await store.clinic.listChairs(tenant.id)).length).toBe(3);
    expect((await store.clinic.listPriceItems(tenant.id)).filter((p) => p.pricePaise > 0).length).toBeGreaterThan(4);
    const desk = await withClinic(await cookieFor(logins.reception.id, tenant.id));
    const day = await dayView(desk, "2026-12-15", now);
    const appts = JSON.stringify(day);
    expect(appts).toContain("Tooth pain");
    expect((await openRequests(desk)).length).toBe(1);

    // Same day again: nothing is duplicated, same clinic.
    const again = await ensureDemo(new Date("2026-12-15T09:00:00Z"));
    expect(again.tenant.id).toBe(tenant.id);
    expect((await openRequests(desk)).length).toBe(1);
    // Next day: a fresh calendar and one more request.
    await ensureDemo(new Date("2026-12-16T04:00:00Z"));
    expect((await openRequests(desk)).length).toBe(2);
  });

  it("turns off emails, team changes and website review in the demo, not in real clinics", async () => {
    const { tenant, logins } = await ensureDemo(new Date("2026-12-15T04:00:00Z"));
    const owner = await withClinic(await cookieFor(logins.owner.id, tenant.id));
    await expect(staff.inviteStaff(owner, { email: "someone@gmail.com", name: "X", role: "reception" })).rejects.toThrow(/demo clinic/);
    await expect(staff.removeStaff(owner, logins.doctor.id)).rejects.toThrow(/demo clinic/);
    await expect(submitSite(owner)).rejects.toThrow(/demo clinic/);
    const real = await approvedClinic("Real Dental");
    expect(await isDemoTenant(real.tenant.id)).toBe(false);
  });
});

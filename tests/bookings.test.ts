// Booking requests: BR-33 to BR-38, BR-50, BR-64, BR-65.
import { describe, it, expect } from "vitest";
import { freshStore, approvedClinic, publishable, bookingBody, cookieFor, inspectStore } from "./helpers";
import { store } from "@/lib/store";
import { takeBooking, SITE_LIMIT_PER_HOUR, DAY_LIMIT, canMoveBooking } from "@/lib/booking";
import { normalizePhone } from "@/lib/phone";
import * as admin from "@/lib/admin";
import * as studio from "@/lib/studio";
import { withClinic } from "@/lib/auth/clinic-scope";

freshStore();

async function liveClinic(name = "Book Dental") {
  const { tenant, login } = await approvedClinic(name);
  return { tenant: await publishable(tenant), login };
}

describe("taking a booking request", () => {
  it("BR-64: the received date is set by our server; a date in the request is ignored", async () => {
    const { tenant } = await liveClinic();
    const before = Date.now();
    const r = await takeBooking(tenant, bookingBody({ receivedAt: "2020-01-01T00:00:00Z", createdAt: "2020-01-01T00:00:00Z", status: "booked", tenantId: "CLN999" }), "1.2.3.4");
    expect(r.ok).toBe(true);
    const b = (await store.listBookings({ tenantId: tenant.id }))[0];
    expect(new Date(b.receivedAt).getTime()).toBeGreaterThanOrEqual(before - 1000);
    expect(b.status).toBe("new");
    expect(b.tenantId).toBe(tenant.id);
  });

  it("BR-64: nobody can change the received date afterwards (the store has no way to)", async () => {
    const { tenant } = await liveClinic();
    await takeBooking(tenant, bookingBody(), "1.2.3.4");
    const b = (await store.listBookings({ tenantId: tenant.id }))[0];
    await store.setBookingStatus(b.id, "contacted");
    expect((await store.getBooking(b.id))!.receivedAt).toBe(b.receivedAt);
  });

  it("BR-34: the consent tick is required", async () => {
    const { tenant } = await liveClinic();
    expect(await takeBooking(tenant, bookingBody({ consent: false }), "1.1.1.1")).toMatchObject({ ok: false, status: 422 });
    expect(await takeBooking(tenant, bookingBody({ consent: undefined }), "1.1.1.1")).toMatchObject({ ok: false, status: 422 });
  });

  it("BR-65: phone numbers are stored normalised to +91XXXXXXXXXX", async () => {
    for (const v of ["98450 12345", "+91 9845012345", "09845012345", "919845012345", "+91-98450-12345"]) expect(normalizePhone(v)).toBe("+919845012345");
    for (const v of ["12345", "5845012345", "", "abc"]) expect(normalizePhone(v)).toBeNull();
    const { tenant } = await liveClinic();
    await takeBooking(tenant, bookingBody({ phone: "098450 12345" }), "1.1.1.1");
    expect((await store.listBookings({ tenantId: tenant.id }))[0].phone).toBe("+919845012345");
  });

  it("BR-35: requests to offline, suspended, unpublished or call-only sites are refused", async () => {
    const off = await liveClinic("Off Dental");
    await admin.takeOffline(off.tenant.id);
    expect((await takeBooking(await store.getTenant(off.tenant.id), bookingBody(), "1.1.1.1")).ok).toBe(false);
    const sus = await liveClinic("Sus Dental");
    await admin.setSuspended(sus.tenant.id, true);
    expect((await takeBooking(await store.getTenant(sus.tenant.id), bookingBody(), "1.1.1.1")).ok).toBe(false);
    const draft = await approvedClinic("Draft Dental");
    expect((await takeBooking(draft.tenant, bookingBody(), "1.1.1.1")).ok).toBe(false);
    expect((await takeBooking(null, bookingBody(), "1.1.1.1")).ok).toBe(false);
    expect(await store.listBookings({})).toHaveLength(0);
  });

  it("BR-36: at most 5 an hour per site and 20 a day overall from one visitor", async () => {
    const AT = new Date("2027-04-01T10:20:00Z"); // fixed: the hour and day windows can't roll over mid-test
    const sites = await Promise.all(["S1", "S2", "S3", "S4", "S5"].map((n) => liveClinic(`${n} Dental`)));
    for (let i = 0; i < SITE_LIMIT_PER_HOUR; i++) expect((await takeBooking(sites[0].tenant, bookingBody(), "9.9.9.9", AT)).ok).toBe(true);
    expect(await takeBooking(sites[0].tenant, bookingBody(), "9.9.9.9", AT)).toMatchObject({ ok: false, status: 429 });
    expect((await takeBooking(sites[0].tenant, bookingBody(), "8.8.8.8", AT)).ok).toBe(true); // another visitor is fine
    // Day limit: 20 accepted across sites (5 per site per hour), then refused.
    let accepted = SITE_LIMIT_PER_HOUR;
    for (const s of sites.slice(1)) for (let i = 0; i < SITE_LIMIT_PER_HOUR; i++) if ((await takeBooking(s.tenant, bookingBody(), "9.9.9.9", AT)).ok) accepted++;
    expect(accepted).toBe(DAY_LIMIT);
  });

  it("BR-50: the activity log and the stored email data hold no patient details", async () => {
    const { tenant } = await liveClinic();
    await takeBooking(tenant, bookingBody({ name: "Zebulon Quint", phone: "9876543210", message: "tooth ache" }), "1.1.1.1");
    const log = JSON.stringify(await store.listAudit({}));
    expect(log).not.toMatch(/Zebulon|9876543210|tooth ache/);
    const { outbox } = await inspectStore();
    expect(outbox.length).toBeGreaterThan(0);
    expect(JSON.stringify(outbox)).not.toMatch(/Zebulon|9876543210|tooth ache/);
  });
});

describe("booking status (BR-38)", () => {
  it("moves new → contacted → booked → closed, and new → closed, nothing else", () => {
    expect(canMoveBooking("new", "contacted")).toBe(true);
    expect(canMoveBooking("contacted", "booked")).toBe(true);
    expect(canMoveBooking("booked", "closed")).toBe(true);
    expect(canMoveBooking("new", "closed")).toBe(true);
    expect(canMoveBooking("closed", "new")).toBe(false);
    expect(canMoveBooking("booked", "new")).toBe(false);
    expect(canMoveBooking("new", "booked")).toBe(false);
  });

  it("the clinic can change it and each change is logged with who did it", async () => {
    const { tenant, login } = await liveClinic();
    await takeBooking(tenant, bookingBody(), "1.1.1.1");
    const b = (await store.listBookings({ tenantId: tenant.id }))[0];
    const ctx = await withClinic(await cookieFor(login.id, tenant.id));
    await studio.setMyBookingStatus(ctx, b.id, "contacted");
    await expect(studio.setMyBookingStatus(ctx, b.id, "new")).rejects.toMatchObject({ status: 422 });
    const entry = (await store.listAudit({ tenantId: tenant.id })).find((a) => a.action.includes("new → contacted"));
    expect(entry).toMatchObject({ actorType: "login", actorLoginId: login.id, actorLabel: login.email });
  });
});

describe("erasing (BR-46, BR-65)", () => {
  it("Ops erases one request at once; the log keeps only its id", async () => {
    const { tenant } = await liveClinic();
    await takeBooking(tenant, bookingBody({ name: "Erase Me" }), "1.1.1.1");
    const b = (await store.listBookings({ tenantId: tenant.id }))[0];
    await admin.eraseBooking(tenant.id, b.id);
    expect(await store.getBooking(b.id)).toBeNull();
    expect(await store.listBookings({ tenantId: tenant.id })).toHaveLength(0);
    expect(JSON.stringify(await store.listAudit({}))).not.toContain("Erase Me");
  });

  it("finds and erases one patient's requests at every clinic, whatever way the number was typed", async () => {
    const a = await liveClinic("PA Dental");
    const b = await liveClinic("PB Dental");
    await takeBooking(a.tenant, bookingBody({ phone: "98450 12345" }), "1.1.1.1");
    await takeBooking(b.tenant, bookingBody({ phone: "+91 9845012345" }), "2.2.2.2");
    await takeBooking(b.tenant, bookingBody({ phone: "9000000009", name: "Someone else" }), "3.3.3.3");
    expect((await admin.findPatient("09845012345")).bookings).toHaveLength(2);
    expect(await admin.erasePatient("919845012345")).toBe(2);
    const left = await store.listBookings({});
    expect(left.map((x) => x.name)).toEqual(["Someone else"]);
  });
});

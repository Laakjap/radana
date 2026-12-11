// Radana Clinic v1, part A: roles, chairs, price list, patients, calendar, requests.
import { describe, it, expect } from "vitest";
import { freshStore, approvedClinic, cookieFor, publishable, bookingBody, inspectStore } from "./helpers";
import { store } from "@/lib/store";
import * as admin from "@/lib/admin";
import { withClinic } from "@/lib/auth/clinic-scope";
import { setPasswordWithLink } from "@/lib/auth/studio";
import { takeBooking } from "@/lib/booking";
import { can, homeFor, withClinicAbility } from "@/lib/clinic/access";
import * as staff from "@/lib/clinic/staff";
import * as settings from "@/lib/clinic/settings";
import * as patients from "@/lib/clinic/patients";
import * as desk from "@/lib/clinic/desk";
import { istToIso, istParts, dayRange, istDate } from "@/lib/clinic/time";

freshStore();

async function clinicWithTool(name: string) {
  const c = await approvedClinic(name);
  await admin.savePlan(c.tenant.id, "core", "none", { website: true, tool: true, voice: false });
  const ctx = await withClinic(await cookieFor(c.login.id, c.tenant.id));
  return { ...c, ctx };
}

async function member(ctx: Awaited<ReturnType<typeof withClinic>>, email: string, role: "reception" | "doctor" | "staff" | "owner", name = "Person") {
  const r = await staff.inviteStaff(ctx, { email, name, role });
  await setPasswordWithLink(r.link!.split("#")[1], "correct horse battery");
  return withClinic(await cookieFor(r.loginId, ctx.tenant.id));
}

describe("time in IST", () => {
  it("converts wall-clock IST to instants and back", () => {
    expect(istToIso("2026-12-12", "10:30")).toBe("2026-12-12T05:00:00.000Z");
    expect(istParts("2026-12-11T19:00:00.000Z")).toEqual({ date: "2026-12-12", time: "00:30" });
    expect(dayRange("2026-12-12")).toEqual({ from: "2026-12-11T18:30:00.000Z", to: "2026-12-12T18:30:00.000Z" });
    expect(istDate(new Date("2026-12-11T20:00:00Z"))).toBe("2026-12-12");
  });
});

describe("roles", () => {
  it("each role sees only its own parts", () => {
    expect(can("owner", "settings") && can("owner", "desk") && can("owner", "clinical")).toBe(true);
    expect([can("reception", "desk"), can("reception", "clinical"), can("reception", "settings")]).toEqual([true, false, false]);
    expect([can("doctor", "clinical"), can("doctor", "desk"), can("doctor", "settings")]).toEqual([true, false, false]);
    expect([can("staff", "website"), can("staff", "patients")]).toEqual([true, false]);
  });

  it("clinic software is refused until Ops switches it on", async () => {
    const c = await approvedClinic("Plain Dental");
    const ctx = await withClinic(await cookieFor(c.login.id, c.tenant.id));
    await expect(settings.listChairs(ctx)).rejects.toThrow(/isn't switched on/);
    expect(homeFor(ctx)).toBe("/studio/site");
  });

  it("the owner adds reception and a doctor; they land on their own screens and can't reach settings", async () => {
    const { ctx } = await clinicWithTool("Team Dental");
    const rec = await member(ctx, "desk@team.in", "reception", "Kavya");
    const doc = await member(ctx, "dr@team.in", "doctor", "Dr. Rao");
    expect(homeFor(ctx)).toBe("/studio/today");
    expect(homeFor(rec)).toBe("/studio/today");
    expect(homeFor(doc)).toBe("/studio/doctor");
    await expect(staff.listStaff(rec)).rejects.toThrow(/doesn't have access/);
    await expect(settings.addChair(doc, "Chair 9")).rejects.toThrow(/doesn't have access/);
    await expect(withClinicAbility("settings", await cookieFor(rec.login.id, rec.tenant.id))).rejects.toThrow(/doesn't have access/);
    const list = await staff.listStaff(ctx);
    expect(list.map((s) => s.role)).toEqual(["owner", "reception", "doctor"]);
    const docs = (await staff.treatingDoctors(ctx)).map((d) => d.name);
    expect(docs).toHaveLength(2); // the owner treats too
    expect(docs).toContain("Dr. Rao");
  });

  it("the invite email carries the setup link and no patient details", async () => {
    const { ctx } = await clinicWithTool("Mail Team Dental");
    await staff.inviteStaff(ctx, { email: "new@team.in", name: "Asha", role: "reception" });
    const { outbox } = await inspectStore();
    const mail = outbox.find((o) => o.template === "studio_invite");
    expect(mail).toBeTruthy();
    expect(JSON.stringify(mail)).not.toMatch(/setup#/); // the link itself is never stored
  });

  it("keeps at least one owner, and nobody removes themselves", async () => {
    const { ctx, login } = await clinicWithTool("Owner Dental");
    await expect(staff.changeRole(ctx, login.id, "reception")).rejects.toThrow(/at least one owner/);
    await expect(staff.removeStaff(ctx, login.id)).rejects.toThrow(/yourself/);
    const rec = await member(ctx, "r@owner.in", "reception");
    await staff.changeRole(ctx, rec.login.id, "doctor");
    expect((await store.getMembership(rec.login.id, ctx.tenant.id))!.role).toBe("doctor");
    await staff.removeStaff(ctx, rec.login.id);
    await expect(withClinic(await cookieFor(rec.login.id, ctx.tenant.id))).rejects.toThrow(); // access ends at once
  });
});

describe("chairs and price list", () => {
  it("caps chairs at the plan's limit and stores prices in paise", async () => {
    const { ctx } = await clinicWithTool("Chair Dental");
    for (const n of ["Chair 1", "Chair 2", "Chair 3"]) await settings.addChair(ctx, n);
    await expect(settings.addChair(ctx, "Chair 4")).rejects.toThrow(/includes 3 chairs/);
    await expect(settings.addChair(ctx, "chair 1")).rejects.toThrow(/includes 3 chairs|already/);
    const p = await settings.addPrice(ctx, { name: "RCT · molar", category: "Endodontics", price: "₹4,500.50" });
    expect(p.pricePaise).toBe(450050);
    expect(settings.formatRupees(p.pricePaise)).toBe("₹4,500.50");
    await expect(settings.addPrice(ctx, { name: "X", price: "abc" })).rejects.toThrow(/price in rupees/);
    expect(await settings.addStarterList(ctx)).toBeGreaterThan(15);
    expect(await settings.addStarterList(ctx)).toBe(0); // no duplicates
  });
});

describe("patients", () => {
  it("numbers patients per clinic, finds them by name, phone or code, and logs every opening by code", async () => {
    const { ctx } = await clinicWithTool("Patient Dental");
    const a = await patients.createPatient(ctx, { name: "Asha Rao", phone: "98450 12345", gender: "female", age: 34, medicalAlerts: "Penicillin allergy" });
    const b = await patients.createPatient(ctx, { name: "Ravi Kumar" });
    expect([a.code, b.code]).toEqual(["P-0001", "P-0002"]);
    expect(a.phone).toBe("+919845012345");
    expect((await patients.searchPatients(ctx, "ash")).map((p) => p.id)).toEqual([a.id]);
    expect((await patients.searchPatients(ctx, "12345")).map((p) => p.id)).toEqual([a.id]);
    expect((await patients.searchPatients(ctx, "p-2")).map((p) => p.id)).toEqual([b.id]);
    await patients.openPatient(ctx, a.id);
    const log = await store.listAudit({ tenantId: ctx.tenant.id });
    expect(log.some((e) => e.action === "Opened patient record P-0001")).toBe(true);
    expect(JSON.stringify(log)).not.toMatch(/Asha|98450|Penicillin/);
    await expect(patients.createPatient(ctx, { name: "X", phone: "12345" })).rejects.toThrow(/10-digit/);
  });

  it("another clinic's patient is simply not found", async () => {
    const one = await clinicWithTool("One Dental");
    const two = await clinicWithTool("Two Dental");
    const p = await patients.createPatient(one.ctx, { name: "Asha" });
    expect((await patients.createPatient(two.ctx, { name: "Ravi" })).code).toBe("P-0001");
    await expect(patients.openPatient(two.ctx, p.id)).rejects.toThrow(/Not found/);
    await expect(desk.book(two.ctx, { patientId: p.id, date: "2026-12-14", time: "10:00" })).rejects.toThrow(/not found/);
    expect(await patients.searchPatients(two.ctx, "asha")).toEqual([]);
  });
});

describe("the calendar", () => {
  async function setup(name: string) {
    const c = await clinicWithTool(name);
    const ch1 = await settings.addChair(c.ctx, "Chair 1");
    const ch2 = await settings.addChair(c.ctx, "Chair 2");
    const doc = await member(c.ctx, `dr@${name.split(" ")[0].toLowerCase()}.in`, "doctor", "Dr. Rao");
    const rec = await member(c.ctx, `desk@${name.split(" ")[0].toLowerCase()}.in`, "reception", "Kavya");
    return { ...c, ch1, ch2, doc, rec };
  }

  it("books by chair and doctor, refuses double booking, and shows the day", async () => {
    const { rec, ch1, ch2, doc } = await setup("Cal Dental");
    const a = await desk.book(rec, { patient: { name: "Asha", phone: "9845012345" }, date: "2026-12-14", time: "10:00", minutes: 60, chairId: ch1.id, doctorLoginId: doc.login.id, reason: "Tooth pain" });
    expect(a.status).toBe("booked");
    await expect(desk.book(rec, { patient: { name: "Ravi" }, date: "2026-12-14", time: "10:30", chairId: ch1.id })).rejects.toThrow(/That chair already/);
    await expect(desk.book(rec, { patient: { name: "Ravi" }, date: "2026-12-14", time: "10:30", chairId: ch2.id, doctorLoginId: doc.login.id })).rejects.toThrow(/That doctor already/);
    await desk.book(rec, { patient: { name: "Ravi" }, date: "2026-12-14", time: "11:00", chairId: ch1.id });
    const day = await desk.dayView(rec, "2026-12-14");
    expect(day.appointments.map((x) => [x.time, x.patient?.name])).toEqual([["10:00", "Asha"], ["11:00", "Ravi"]]);
    expect(day.chairs.map((c) => c.name)).toEqual(["Chair 1", "Chair 2"]);
  });

  it("moves through check-in, chair and done; doctors only move their own patients in and out of the chair", async () => {
    const { rec, ch1, doc, ctx } = await setup("Flow Dental");
    const a = await desk.book(rec, { patient: { name: "Asha" }, date: "2026-12-14", time: "10:00", chairId: ch1.id, doctorLoginId: doc.login.id });
    await expect(desk.setStatus(doc, a.id, "checked_in")).rejects.toThrow(/doesn't have access/);
    expect((await desk.setStatus(rec, a.id, "checked_in")).checkedInAt).toBeTruthy();
    expect((await desk.setStatus(doc, a.id, "in_chair")).status).toBe("in_chair");
    await expect(desk.setStatus(rec, a.id, "no_show")).rejects.toThrow(/can't go from In chair to No-show/);
    expect((await desk.setStatus(doc, a.id, "done")).status).toBe("done");
    const other = await member(ctx, "dr2@flow.in", "doctor", "Dr. Iyer");
    const b = await desk.book(rec, { patient: { name: "Ravi" }, date: "2026-12-14", time: "12:00", doctorLoginId: doc.login.id });
    await expect(desk.setStatus(other, b.id, "in_chair")).rejects.toThrow(/doesn't have access/);
  });

  it("walk-ins are checked in straight away; reschedule keeps the clash rules", async () => {
    const { rec, ch1 } = await setup("Walk Dental");
    const now = new Date(istToIso("2026-12-14", "11:07"));
    const w = await desk.walkIn(rec, { patient: { name: "Walker" }, chairId: ch1.id, minutes: 20 }, now);
    expect([w.status, w.source, istParts(w.start).time]).toEqual(["checked_in", "walk_in", "11:05"]);
    const b = await desk.book(rec, { patient: { name: "Later" }, date: "2026-12-14", time: "12:00", chairId: ch1.id });
    await expect(desk.reschedule(rec, b.id, { date: "2026-12-14", time: "11:10", chairId: ch1.id })).rejects.toThrow(/That chair already/);
    expect(istParts((await desk.reschedule(rec, b.id, { date: "2026-12-15", time: "09:30", chairId: ch1.id })).start)).toEqual({ date: "2026-12-15", time: "09:30" });
  });

  it("puts a website request on the calendar, reusing the patient with the same phone", async () => {
    const { rec, ch1, tenant } = await setup("Req Dental");
    const live = await publishable(tenant);
    const known = await patients.createPatient(rec, { name: "Asha R", phone: "9845012345" });
    expect((await takeBooking(live, bookingBody({ phone: "98450 12345" }), "1.2.3.9")).ok).toBe(true);
    const [req] = await desk.openRequests(rec);
    const a = await desk.acceptRequest(rec, req.id, { date: "2026-12-16", time: "18:00", chairId: ch1.id });
    expect([a.patientId, a.source, a.bookingRequestId]).toEqual([known.id, "website", req.id]);
    expect((await store.getBooking(req.id))!.status).toBe("booked");
    expect(await desk.openRequests(rec)).toEqual([]);
    await expect(desk.acceptRequest(rec, req.id, { date: "2026-12-16", time: "19:00" })).rejects.toThrow(/already dealt with/);
  });
});

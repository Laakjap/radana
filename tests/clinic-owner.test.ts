// Radana Clinic v1, part D: the owner's overview.
import { describe, it, expect } from "vitest";
import { freshStore, approvedClinic, cookieFor } from "./helpers";
import * as admin from "@/lib/admin";
import { withClinic } from "@/lib/auth/clinic-scope";
import { setPasswordWithLink } from "@/lib/auth/studio";
import * as staff from "@/lib/clinic/staff";
import * as settings from "@/lib/clinic/settings";
import * as desk from "@/lib/clinic/desk";
import * as visits from "@/lib/clinic/visits";
import * as billing from "@/lib/clinic/billing";
import { ownerSummary, periodRange } from "@/lib/clinic/owner";
import { istDate, istToIso } from "@/lib/clinic/time";

freshStore();

describe("owner overview", () => {
  it("adds up the day: money, dues, seen, no-shows, by doctor and by source, with no patient names in activity", async () => {
    const c = await approvedClinic("Owner View Dental");
    await admin.savePlan(c.tenant.id, "core", "none", { website: true, tool: true, voice: false });
    const owner = await withClinic(await cookieFor(c.login.id, c.tenant.id));
    const inv = await staff.inviteStaff(owner, { email: "dr@ov.in", name: "Dr. Rao", role: "doctor" });
    await setPasswordWithLink(inv.link!.split("#")[1], "correct horse battery");
    const doc = await withClinic(await cookieFor(inv.loginId, owner.tenant.id));
    const price = await settings.addPrice(owner, { name: "Consultation", price: "500" });
    const today = istDate();
    const a = await desk.book(owner, { patient: { name: "Asha Rao" }, date: today, time: "10:00", doctorLoginId: doc.login.id });
    const b = await desk.book(owner, { patient: { name: "Ravi" }, date: today, time: "11:00", doctorLoginId: doc.login.id });
    await desk.walkIn(owner, { patient: { name: "Walker" } }, new Date(istToIso(today, "12:00")));
    await desk.setStatus(owner, b.id, "no_show");
    const { visit } = await visits.openVisit(doc, a.id);
    await visits.signAndSend(doc, visit.id, { notes: { diagnosis: "x" }, items: [{ priceItemId: price.id }] });
    const { invoice } = await billing.createBill(owner, { visitId: visit.id, lines: [{ priceItemId: price.id }] });
    await billing.takePayment(owner, invoice.id, { amount: "300", method: "upi" });

    const s = await ownerSummary(owner, "today");
    expect([s.collectedPaise, s.billedPaise, s.duePaise, s.duePatients]).toEqual([30000, 50000, 20000, 1]);
    expect([s.appointments, s.seen, s.noShows, s.noShowRate, s.walkIns, s.newPatients]).toEqual([3, 1, 1, 33, 1, 3]);
    expect(s.byDoctor.find((d) => d.name === "Dr. Rao")).toEqual({ name: "Dr. Rao", seen: 1, noShow: 1, billedPaise: 50000, signed: 1 });
    expect(s.sources.find((x) => x.key === "walk_in")?.n).toBe(1);
    expect(s.usage.chairs.limit).toBe(3);
    expect(JSON.stringify(s.activity)).not.toMatch(/Asha|Ravi|Walker/);
    await expect(ownerSummary(doc, "today")).rejects.toThrow(/doesn't have access/);
  });

  it("periods cover today, the last 7 days and the month so far, in IST", () => {
    const now = new Date("2026-12-12T20:00:00Z"); // 13 Dec, 1:30 am IST
    expect(periodRange("today", now).start).toBe("2026-12-13");
    expect(periodRange("week", now).start).toBe("2026-12-07");
    expect(periodRange("month", now)).toMatchObject({ start: "2026-12-01", end: "2026-12-13" });
  });
});

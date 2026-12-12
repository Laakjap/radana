// Radana Clinic v1, part C: bills, part payments, dues, receipts.
import { describe, it, expect } from "vitest";
import { freshStore, approvedClinic, cookieFor } from "./helpers";
import { store } from "@/lib/store";
import * as admin from "@/lib/admin";
import { withClinic } from "@/lib/auth/clinic-scope";
import { setPasswordWithLink } from "@/lib/auth/studio";
import * as staff from "@/lib/clinic/staff";
import * as settings from "@/lib/clinic/settings";
import * as desk from "@/lib/clinic/desk";
import * as visits from "@/lib/clinic/visits";
import * as billing from "@/lib/clinic/billing";

freshStore();

async function clinic(name: string) {
  const c = await approvedClinic(name);
  await admin.savePlan(c.tenant.id, "core", "none", { website: true, tool: true, voice: false });
  const owner = await withClinic(await cookieFor(c.login.id, c.tenant.id));
  const add = async (email: string, role: "doctor" | "reception") => {
    const r = await staff.inviteStaff(owner, { email, name: role, role });
    await setPasswordWithLink(r.link!.split("#")[1], "correct horse battery");
    return withClinic(await cookieFor(r.loginId, owner.tenant.id));
  };
  const slug = name.split(" ")[0].toLowerCase();
  const doc = await add(`dr@${slug}.in`, "doctor");
  const rec = await add(`desk@${slug}.in`, "reception");
  const rct = await settings.addPrice(owner, { name: "RCT · molar", category: "Endodontics", price: "4500" });
  const xray = await settings.addPrice(owner, { name: "IOPA X-ray", category: "Investigation", price: "300" });
  const white = await settings.addPrice(owner, { name: "Teeth whitening", category: "Cosmetic", price: "8000", taxPct: 18 });
  const appt = await desk.book(rec, { patient: { name: "Asha Rao", phone: "9845012345" }, date: "2026-12-14", time: "10:00", doctorLoginId: doc.login.id });
  return { owner, doc, rec, rct, xray, white, appt };
}

describe("totals", () => {
  it("applies the discount before tax, line by line", () => {
    const lines = [
      { priceItemId: "a", name: "RCT", qty: 1, pricePaise: 450000, taxPct: 0, tooth: "" },
      { priceItemId: "b", name: "Whitening", qty: 1, pricePaise: 800000, taxPct: 18, tooth: "" },
    ];
    expect(billing.totals(lines, 0)).toEqual({ subtotalPaise: 1250000, discountPaise: 0, taxPaise: 144000, totalPaise: 1394000 });
    // ₹1,250 off a ₹12,500 bill = 10% off each line; tax falls to 18% of ₹7,200
    expect(billing.totals(lines, 125000)).toEqual({ subtotalPaise: 1250000, discountPaise: 125000, taxPaise: 129600, totalPaise: 1254600 });
  });
});

describe("bills and payments", () => {
  it("bills the doctor's handoff, takes part payments, and keeps what's due", async () => {
    const { doc, rec, rct, xray, appt } = await clinic("Bill Dental");
    const { visit } = await visits.openVisit(doc, appt.id);
    await visits.signAndSend(doc, visit.id, { notes: { diagnosis: "Pulpitis 36" }, items: [{ priceItemId: xray.id }, { priceItemId: rct.id, tooth: "36" }] });
    const lines = (await store.clinic.getVisit(visit.id))!.items.map((i) => ({ priceItemId: i.priceItemId, qty: i.qty, tooth: i.tooth }));
    const { invoice, receiptUrl } = await billing.createBill(rec, { visitId: visit.id, lines, discount: "300" });
    expect([invoice.number, invoice.totalPaise, invoice.status]).toEqual(["R-0001", 450000, "open"]);
    expect(receiptUrl).toMatch(/\/r\/[A-Za-z0-9_-]{20,}$/);
    expect(await visits.handoffs(rec)).toEqual([]); // billed = off the desk list
    await expect(billing.createBill(rec, { visitId: visit.id, lines })).rejects.toThrow(/already has a bill/);

    await billing.takePayment(rec, invoice.id, { amount: "2000", method: "upi", reference: "UPI123" });
    await expect(billing.takePayment(rec, invoice.id, { amount: "3000", method: "cash" })).rejects.toThrow(/more than the ₹2,500 due/);
    const paid = await billing.takePayment(rec, invoice.id, { amount: "2,500", method: "cash" });
    expect([paid.paidPaise, paid.status]).toEqual([450000, "paid"]);
    await expect(billing.takePayment(rec, invoice.id, { amount: "1", method: "cash" })).rejects.toThrow(/already paid/);

    const day = await billing.moneyDay(rec, undefined, new Date());
    expect(day.collectedPaise).toBe(450000);
    expect(day.byMethod).toEqual({ upi: 200000, card: 0, cash: 250000, other: 0 });
    const log = JSON.stringify(await store.listAudit({ tenantId: rec.tenant.id }));
    expect(log).toMatch(/Took ₹2,000 by UPI on R-0001/);
    expect(log).not.toMatch(/Asha|98450/);
  });

  it("the receipt link shows the bill to anyone holding it, and nothing once cancelled", async () => {
    const { rec, owner, xray, appt } = await clinic("Receipt Dental");
    const { invoice, receiptUrl } = await billing.createBill(rec, { patientId: appt.patientId, lines: [{ priceItemId: xray.id }] });
    const token = receiptUrl.split("/r/")[1];
    const r = await billing.receiptByToken(token);
    expect([r?.patientFirstName, r?.invoice.number, r?.clinic.name]).toEqual(["Asha", "R-0001", "Receipt Dental"]);
    expect(await billing.receiptByToken("x".repeat(43))).toBeNull();
    const fresh = await billing.newReceiptLink(rec, invoice.id);
    expect(await billing.receiptByToken(token)).toBeNull(); // the old link stops working
    expect(await billing.receiptByToken(fresh.split("/r/")[1])).not.toBeNull();
    await expect(billing.cancelBill(rec, invoice.id, "mistake")).rejects.toThrow(/doesn't have access/);
    await billing.cancelBill(owner, invoice.id, "Wrong patient");
    expect(await billing.receiptByToken(fresh.split("/r/")[1])).toBeNull();
  });

  it("refuses to cancel a bill with payments, and keeps clinics apart", async () => {
    const one = await clinic("One Dental");
    const two = await clinic("Two Dental");
    const { invoice } = await billing.createBill(one.rec, { patientId: one.appt.patientId, lines: [{ priceItemId: one.rct.id, price: "4000" }] });
    expect(invoice.totalPaise).toBe(400000); // desk price override
    await billing.takePayment(one.rec, invoice.id, { amount: "100", method: "card" });
    await expect(billing.cancelBill(one.owner, invoice.id, "x")).rejects.toThrow(/with payments/);
    await expect(billing.takePayment(two.rec, invoice.id, { amount: "100", method: "card" })).rejects.toThrow(/Not found/);
    await expect(billing.createBill(two.rec, { patientId: one.appt.patientId, lines: [{ priceItemId: two.rct.id }] })).rejects.toThrow(/not found/);
    await expect(billing.createBill(one.rec, { patientId: one.appt.patientId, lines: [{ priceItemId: two.rct.id }] })).rejects.toThrow(/price list/);
    expect((await billing.patientBalance(one.rec, one.appt.patientId)).duePaise).toBe(390000);
    await expect(billing.createBill(one.doc, { patientId: one.appt.patientId, lines: [{ priceItemId: one.rct.id }] })).rejects.toThrow(/doesn't have access/);
  });

  it("writes the WhatsApp receipt and reminder", async () => {
    const { rec, xray, appt } = await clinic("Wa Dental");
    const { invoice, receiptUrl } = await billing.createBill(rec, { patientId: appt.patientId, lines: [{ priceItemId: xray.id }] });
    const msg = billing.receiptMessage(rec.tenant, "Asha Rao", invoice, receiptUrl, appt);
    expect(msg).toMatch(/^Hello Asha, thank you for visiting Wa Dental\. ₹300 due\. Receipt R-0001: https:\/\/.+\/r\/.+ Your next visit is Mon, 14 Dec at 10:00 am\.$/);
    expect(billing.reminderMessage(rec.tenant, "Asha Rao", appt)).toMatch(/Mon, 14 Dec at 10:00 am/);
    expect(billing.whatsappLink("+919845012345", "hi there")).toBe("https://wa.me/919845012345?text=hi%20there");
  });
});

// Bills, part payments, dues and receipts. Reception and the owner bill; only the owner cancels.
// WhatsApp messages are wa.me links the desk taps to send from the clinic's own WhatsApp
// (no Meta charges); the WhatsApp Business API comes later (docs/CLINIC-V1-PLAN.md).
import { store } from "../store";
import { HttpError } from "../auth/errors";
import { audit, loginActor, publicName } from "../tenants";
import { randomToken, sha256 } from "../auth/crypto";
import { appOrigin } from "../origin";
import type { ClinicContext } from "../auth/clinic-scope";
import type { Tenant } from "../types";
import { requireAbility } from "./access";
import { rupeesToPaise, formatRupees } from "./settings";
import { dayRange, istDate, istParts, dayLabel, clock } from "./time";
import type { Invoice, InvoiceLine, PayMethod, Appointment } from "./types";

const bad = (m: string): never => { throw new HttpError(422, m); };
const clean = (v: unknown, n: number) => String(v ?? "").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim().slice(0, n);
const METHODS: PayMethod[] = ["upi", "card", "cash", "other"];
export const METHOD_LABEL: Record<PayMethod, string> = { upi: "UPI", card: "Card", cash: "Cash", other: "Other" };

/** Discount lowers the taxable amount of every line in proportion. */
export function totals(lines: InvoiceLine[], discountPaise: number) {
  const subtotal = lines.reduce((s, l) => s + l.pricePaise * l.qty, 0);
  const discount = Math.min(Math.max(0, discountPaise), subtotal);
  const share = subtotal ? (subtotal - discount) / subtotal : 0;
  const tax = lines.reduce((s, l) => s + Math.round(l.pricePaise * l.qty * share * (l.taxPct / 100)), 0);
  return { subtotalPaise: subtotal, discountPaise: discount, taxPaise: tax, totalPaise: subtotal - discount + tax };
}

async function ownPatient(ctx: ClinicContext, id: string) {
  const p = await store.clinic.getPatient(id);
  if (!p || p.tenantId !== ctx.tenant.id) throw new HttpError(404, "Patient not found.");
  return p;
}
async function ownInvoice(ctx: ClinicContext, id: string) {
  const i = await store.clinic.getInvoice(id);
  if (!i || i.tenantId !== ctx.tenant.id) throw new HttpError(404, "Not found.");
  return i;
}

export interface BillInput { patientId?: unknown; visitId?: unknown; lines?: unknown; discount?: unknown }

/** Makes a bill, from the doctor's handoff (visitId) or from lines picked at the desk. Returns the receipt link once. */
export async function createBill(ctx: ClinicContext, input: BillInput) {
  requireAbility(ctx, "desk");
  let patientId = String(input.patientId ?? "");
  let visitId: string | null = null;
  if (input.visitId) {
    const v = await store.clinic.getVisit(String(input.visitId));
    if (!v || v.tenantId !== ctx.tenant.id) throw new HttpError(404, "Visit not found.");
    if (!v.sentAt) bad("The doctor hasn't sent this visit yet.");
    if (await store.clinic.getInvoiceByVisit(v.id)) bad("This visit already has a bill.");
    visitId = v.id;
    patientId = v.patientId;
  }
  await ownPatient(ctx, patientId);
  const list = await store.clinic.listPriceItems(ctx.tenant.id);
  if (!Array.isArray(input.lines) || !input.lines.length) bad("Add at least one item to the bill.");
  const lines: InvoiceLine[] = (input.lines as Record<string, unknown>[]).slice(0, 40).map((l) => {
    // A one-off item (not on the price list): the desk types its name and price.
    if (!l?.priceItemId) {
      const name = clean(l?.name, 60);
      if (!name) bad("Give the extra item a name.");
      const qty1 = Number(l?.qty ?? 1);
      if (!Number.isInteger(qty1) || qty1 < 1 || qty1 > 32) bad("Quantity must be 1 to 32.");
      const price1 = rupeesToPaise(l?.price);
      if (!price1) bad(`Enter a price in rupees for ${name}.`);
      const tooth1 = clean(l?.tooth, 2);
      if (tooth1 && !/^[1-8][1-8]$/.test(tooth1)) bad(`"${tooth1}" isn't a tooth number.`);
      return { priceItemId: "", name, qty: qty1, pricePaise: price1!, taxPct: 0, tooth: tooth1 };
    }
    const p = list.find((x) => x.id === String(l?.priceItemId ?? ""));
    if (!p) bad("That item isn't on the clinic's price list any more.");
    const qty = Number(l?.qty ?? 1);
    if (!Number.isInteger(qty) || qty < 1 || qty > 32) bad("Quantity must be 1 to 32.");
    // The desk may change a price for this bill (e.g. a package rate); the list price is the default.
    const price = l?.price === undefined || l?.price === "" ? p!.pricePaise : rupeesToPaise(l.price);
    if (price === null) bad(`Enter a price in rupees for ${p!.name}.`);
    const tooth = clean(l?.tooth, 2);
    if (tooth && !/^[1-8][1-8]$/.test(tooth)) bad(`"${tooth}" isn't a tooth number.`);
    return { priceItemId: p!.id, name: p!.name, qty, pricePaise: price!, taxPct: p!.taxPct, tooth };
  });
  const discount = input.discount === undefined || input.discount === "" ? 0 : rupeesToPaise(input.discount);
  if (discount === null) bad("Enter the discount in rupees.");
  const t = totals(lines, discount!);
  if (discount! > t.subtotalPaise) bad("The discount is more than the bill.");
  const token = randomToken();
  const inv = await store.clinic.addInvoice({
    tenantId: ctx.tenant.id, patientId, visitId, createdBy: ctx.login.email, lines, ...t, paidPaise: 0,
    status: t.totalPaise === 0 ? "paid" : "open", voidReason: "", receiptHash: sha256(token),
  });
  if (visitId) await store.clinic.updateVisit(visitId, { deskDoneAt: new Date().toISOString() });
  const p = await store.clinic.getPatient(patientId);
  await audit(ctx.tenant.id, loginActor(ctx.login), `Made bill ${inv.number} for ${p?.code ?? "a patient"}`);
  return { invoice: inv, receiptUrl: receiptUrl(token) };
}

export const receiptUrl = (token: string) => `${appOrigin()}/r/${token}`;

export async function takePayment(ctx: ClinicContext, invoiceId: string, input: { amount?: unknown; method?: unknown; reference?: unknown }) {
  requireAbility(ctx, "desk");
  const inv = await ownInvoice(ctx, invoiceId);
  if (inv.status === "void") bad("This bill was cancelled.");
  if (inv.status === "paid") bad("This bill is already paid in full.");
  const amount = rupeesToPaise(input.amount);
  if (!amount) bad("Enter the amount paid.");
  const method = String(input.method ?? "") as PayMethod;
  if (!METHODS.includes(method)) bad("Choose UPI, card, cash or other.");
  const due = inv.totalPaise - inv.paidPaise;
  if (amount! > due) bad(`That's more than the ${formatRupees(due)} due.`);
  let r;
  try {
    r = await store.clinic.addPayment({ tenantId: ctx.tenant.id, invoiceId, amountPaise: amount!, method, reference: clean(input.reference, 60), takenBy: ctx.login.email });
  } catch (e) {
    if ((e as Error).message === "OVERPAY") bad("Someone else just recorded a payment on this bill. Refresh and check what's due.");
    throw e;
  }
  await audit(ctx.tenant.id, loginActor(ctx.login), `Took ${formatRupees(amount!)} by ${METHOD_LABEL[method]} on ${inv.number}`);
  return r.invoice;
}

/** Owner only, and only before any payment: a paid bill stays in the ledger. */
export async function cancelBill(ctx: ClinicContext, invoiceId: string, reasonIn: unknown) {
  requireAbility(ctx, "settings");
  const inv = await ownInvoice(ctx, invoiceId);
  const reason = clean(reasonIn, 200);
  if (!reason) bad("Say why the bill is cancelled.");
  if (inv.paidPaise > 0) bad("A bill with payments can't be cancelled. Give a discount on the next bill instead.");
  if (inv.status === "void") return inv;
  const r = await store.clinic.updateInvoice(invoiceId, { status: "void", voidReason: reason });
  if (inv.visitId) await store.clinic.updateVisit(inv.visitId, { deskDoneAt: null });
  await audit(ctx.tenant.id, loginActor(ctx.login), `Cancelled bill ${inv.number}: ${reason}`);
  return r;
}

/** A new receipt link (the old one stops working). Used when the desk opens a bill again. */
export async function newReceiptLink(ctx: ClinicContext, invoiceId: string) {
  requireAbility(ctx, "desk");
  const inv = await ownInvoice(ctx, invoiceId);
  const token = randomToken();
  await store.clinic.updateInvoice(inv.id, { receiptHash: sha256(token) });
  return receiptUrl(token);
}

export async function billView(ctx: ClinicContext, invoiceId: string) {
  requireAbility(ctx, "desk");
  const inv = await ownInvoice(ctx, invoiceId);
  const [payments, patient] = await Promise.all([store.clinic.listPayments(inv.id), store.clinic.getPatient(inv.patientId)]);
  return { invoice: inv, payments, patient: patient! };
}

/** Today's (or a day's) money: bills made, payments by method, and everything still due. */
export async function moneyDay(ctx: ClinicContext, dateIn?: string, now = new Date()) {
  requireAbility(ctx, "desk");
  const date = dateIn && /^\d{4}-\d{2}-\d{2}$/.test(dateIn) ? dateIn : istDate(now);
  const { from, to } = dayRange(date);
  const [bills, pays, open] = await Promise.all([
    store.clinic.listInvoices(ctx.tenant.id, from, to), store.clinic.listPaymentsBetween(ctx.tenant.id, from, to), store.clinic.listOpenInvoices(ctx.tenant.id),
  ]);
  const byMethod = Object.fromEntries(METHODS.map((m) => [m, pays.filter((p) => p.method === m).reduce((s, p) => s + p.amountPaise, 0)])) as Record<PayMethod, number>;
  const ids = Array.from(new Set([...bills, ...open].map((b) => b.patientId)));
  const people = new Map<string, { code: string; name: string; phone: string }>();
  for (const id of ids) { const p = await store.clinic.getPatient(id); if (p) people.set(id, { code: p.code, name: p.name, phone: p.phone }); }
  return {
    date,
    bills: bills.map((b) => ({ ...b, patient: people.get(b.patientId) ?? null })),
    collectedPaise: pays.reduce((s, p) => s + p.amountPaise, 0),
    byMethod,
    dues: open.filter((b) => b.totalPaise > b.paidPaise).map((b) => ({ ...b, duePaise: b.totalPaise - b.paidPaise, patient: people.get(b.patientId) ?? null })),
  };
}

export async function patientBalance(ctx: ClinicContext, patientId: string) {
  requireAbility(ctx, "patients");
  await ownPatient(ctx, patientId);
  const bills = await store.clinic.listPatientInvoices(patientId);
  return { bills, duePaise: bills.filter((b) => b.status === "open").reduce((s, b) => s + b.totalPaise - b.paidPaise, 0) };
}

// ---- Public receipt (link sent to the patient) ----

export async function receiptByToken(token: string) {
  if (!/^[A-Za-z0-9_-]{20,}$/.test(token)) return null;
  const inv = await store.clinic.getInvoiceByReceiptHash(sha256(token));
  if (!inv || inv.status === "void") return null;
  const [t, p, pays] = await Promise.all([store.getTenant(inv.tenantId), store.clinic.getPatient(inv.patientId), store.clinic.listPayments(inv.id)]);
  if (!t || !p) return null;
  const d = t.site.published ?? t.site.draft;
  return {
    clinic: { name: publicName(t), address: [d?.address, d?.area, d?.city].filter(Boolean).join(", "), phone: d?.phone || t.contactNumber },
    patientFirstName: p.name.split(" ")[0], invoice: inv, payments: pays,
  };
}

// ---- WhatsApp messages (sent by the desk from the clinic's own WhatsApp) ----

const waLink = (phone: string, text: string) => `https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;

export function receiptMessage(t: Tenant, patientName: string, inv: Invoice, url: string, next: Appointment | null) {
  const name = publicName(t);
  const first = patientName.split(" ")[0];
  const paid = inv.paidPaise ? `Paid ${formatRupees(inv.paidPaise)}` : "";
  const due = inv.totalPaise - inv.paidPaise > 0 ? `${paid ? ", " : ""}${formatRupees(inv.totalPaise - inv.paidPaise)} due` : "";
  const nx = next ? ` Your next visit is ${dayLabel(istParts(next.start).date)} at ${clock(istParts(next.start).time)}.` : "";
  return `Hello ${first}, thank you for visiting ${name}. ${paid}${due}. Receipt ${inv.number}: ${url}${nx}`;
}

export function reminderMessage(t: Tenant, patientName: string, a: Appointment) {
  const p = istParts(a.start);
  return `Hello ${patientName.split(" ")[0]}, a reminder of your visit to ${publicName(t)} on ${dayLabel(p.date)} at ${clock(p.time)}. Reply 1 to confirm, or call us to change the time.`;
}

export const whatsappLink = waLink;

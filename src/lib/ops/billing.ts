// What each clinic pays Radana (the subscription), kept by Ops.
// Clinics pay by UPI or bank transfer for now, so Ops records each payment here;
// "paid until" moves forward by the months paid. Free months work the same way
// with ₹0, like LaakJap's "grant Pro".
// Stored in system_state (one key for all clinics): no SQL migration needed.
import { store } from "../store";
import { audit, OPS, type Actor } from "../tenants";
import { PLANS } from "../plans";
import { isDemoTenant } from "../demo-guard";
import type { Tenant } from "../types";

export const BILLING_KEY = "ops_billing";
export const PAY_METHODS = ["upi", "bank", "card", "cash", "free"] as const;
export type PayMethod = (typeof PAY_METHODS)[number];
export const GST_PCT = 18;

export interface SubPayment { id: string; at: string; amountInr: number; months: number; method: PayMethod; ref: string; note: string }
export interface ClinicBilling {
  /** Monthly price before GST; null = the plan's list price. */
  priceInr: number | null;
  paidUntil: string | null; // YYYY-MM-DD, last day covered
  setupFeePaid: boolean;
  payments: SubPayment[]; // newest first
  note: string;
}
export type BillState = "paid" | "due_soon" | "overdue" | "not_started" | "no_charge";
export const BILL_LABEL: Record<BillState, string> = {
  paid: "Paid", due_soon: "Due soon", overdue: "Overdue", not_started: "Not started", no_charge: "No charge",
};

export class BillingError extends Error {}
const fail = (m: string): never => { throw new BillingError(m); };

const empty = (): ClinicBilling => ({ priceInr: null, paidUntil: null, setupFeePaid: false, payments: [], note: "" });
const day = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (ymd: string, n: number) => { const d = new Date(`${ymd}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return day(d); };
/** Same day of the month, n months on (31 Jan + 1 month = 28/29 Feb). */
export function addMonths(ymd: string, n: number) {
  const [y, m, dd] = ymd.split("-").map(Number);
  const target = new Date(Date.UTC(y, m - 1 + n, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(dd, last));
  return day(target);
}

export async function allBilling(): Promise<Record<string, ClinicBilling>> {
  return (await store.getState<Record<string, ClinicBilling>>(BILLING_KEY)) ?? {};
}
export async function getBilling(tenantId: string) {
  return (await allBilling())[tenantId] ?? empty();
}
async function update(tenantId: string, fn: (b: ClinicBilling) => void) {
  const all = await allBilling();
  const b = all[tenantId] ?? empty();
  fn(b);
  all[tenantId] = b;
  await store.setState(BILLING_KEY, all);
  return b;
}

/** Monthly price before GST for this clinic. */
export const monthlyPrice = (t: Tenant, b: ClinicBilling) => b.priceInr ?? PLANS[t.plan]?.priceInr ?? 0;
/** Clinics that count as paying customers: approved, not the demo. */
export async function isCustomer(t: Tenant) {
  return t.status === "approved" && !(await isDemoTenant(t.id));
}

export function billState(t: Tenant, b: ClinicBilling, now = new Date()): BillState {
  if (t.status !== "approved" || monthlyPrice(t, b) === 0) return "no_charge";
  if (!b.paidUntil) return "not_started";
  const today = day(now);
  if (b.paidUntil < today) return "overdue";
  if (b.paidUntil <= addDays(today, 7)) return "due_soon";
  return "paid";
}

function cleanMonths(n: unknown) {
  const m = Math.round(Number(n));
  if (!Number.isFinite(m) || m < 1 || m > 24) fail("Months must be between 1 and 24.");
  return m;
}

/** Records a subscription payment and moves "paid until" forward. */
export async function recordPayment(t: Tenant, input: { amountInr: unknown; months: unknown; method: unknown; ref?: unknown; note?: unknown }, now = new Date(), actor: Actor = OPS) {
  const months = cleanMonths(input.months);
  const amount = Math.round(Number(input.amountInr));
  if (!Number.isFinite(amount) || amount < 0 || amount > 10_000_000) fail("Amount looks wrong.");
  const method = PAY_METHODS.includes(input.method as PayMethod) ? (input.method as PayMethod) : fail("Pick how they paid.");
  if (method !== "free" && amount === 0) fail("Amount is ₹0. Use free months instead.");
  const ref = String(input.ref ?? "").trim().slice(0, 80);
  const note = String(input.note ?? "").trim().slice(0, 200);
  let until = "";
  const b = await update(t.id, (b) => {
    // Continue from the day after the last covered day, even if it lapsed (a late payer
    // still used Radana); the first payment starts today. Ops can fix "paid until" by hand.
    const from = b.paidUntil ? addDays(b.paidUntil, 1) : day(now);
    b.paidUntil = addDays(addMonths(from, months), -1);
    until = b.paidUntil;
    b.payments.unshift({ id: `sp_${now.getTime().toString(36)}${Math.random().toString(36).slice(2, 6)}`, at: now.toISOString(), amountInr: amount, months, method, ref, note });
    b.payments = b.payments.slice(0, 120);
  });
  await audit(t.id, actor, method === "free"
    ? `Gave ${months} free month(s), paid until ${until}${note ? ` (${note})` : ""}`
    : `Recorded subscription payment ₹${amount.toLocaleString("en-IN")} (${method}) for ${months} month(s), paid until ${until}`);
  return b;
}

export const grantFreeMonths = (t: Tenant, months: unknown, reason: unknown, now = new Date(), actor: Actor = OPS) =>
  recordPayment(t, { amountInr: 0, months, method: "free", note: String(reason ?? "").trim() || "Free months" }, now, actor);

export async function setBillingTerms(t: Tenant, input: { priceInr?: unknown; setupFeePaid?: unknown; note?: unknown; paidUntil?: unknown }, actor: Actor = OPS) {
  const b = await update(t.id, (b) => {
    if (input.priceInr !== undefined) {
      const raw = String(input.priceInr).trim();
      if (raw === "") b.priceInr = null;
      else {
        const p = Math.round(Number(raw));
        if (!Number.isFinite(p) || p < 0 || p > 1_000_000) fail("Price looks wrong.");
        b.priceInr = p;
      }
    }
    if (input.setupFeePaid !== undefined) b.setupFeePaid = input.setupFeePaid === true;
    if (input.note !== undefined) b.note = String(input.note).trim().slice(0, 300);
    if (input.paidUntil !== undefined) {
      const v = String(input.paidUntil).trim();
      if (v && !/^\d{4}-\d{2}-\d{2}$/.test(v)) fail("Paid until must be a date.");
      b.paidUntil = v || null;
    }
  });
  await audit(t.id, actor, `Billing terms: ${b.priceInr === null ? "list price" : `₹${b.priceInr}/month`}${b.setupFeePaid ? ", setup fee paid" : ""}${b.paidUntil ? `, paid until ${b.paidUntil}` : ""}`);
  return b;
}

/** A WhatsApp message to the clinic about its subscription (sent from Patil's phone). */
export function reminderLink(t: Tenant, b: ClinicBilling, now = new Date()) {
  const digits = t.contactNumber.replace(/\D/g, "").slice(-10);
  if (digits.length !== 10) return null;
  const price = monthlyPrice(t, b);
  const gst = Math.round((price * GST_PCT) / 100);
  const state = billState(t, b, now);
  const when = b.paidUntil ? new Date(`${addDays(b.paidUntil, 1)}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "this month";
  const lead = state === "overdue" ? `your Radana ${PLANS[t.plan]?.label ?? ""} plan was due on ${when}` : `your Radana ${PLANS[t.plan]?.label ?? ""} plan renews on ${when}`;
  const text = `Hello ${t.brandName}, a quick note: ${lead}. Amount: ₹${price.toLocaleString("en-IN")} + GST ₹${gst.toLocaleString("en-IN")} = ₹${(price + gst).toLocaleString("en-IN")} per month. Reply here once paid and I'll send the receipt. Thank you! — Radana`;
  return `https://wa.me/91${digits}?text=${encodeURIComponent(text)}`;
}

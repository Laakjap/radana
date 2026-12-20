// The Ops command centre: how Radana the business is doing, how each clinic is
// using it, and what needs Patil's attention today. Counts and clinic names only:
// nothing here reads a patient's name, phone or notes (BR-50), so it is also safe
// to hand to the Ops assistant.
import { store } from "../store";
import { PLANS, planLabel } from "../plans";
import { publicName } from "../tenants";
import { isLive } from "../resolve";
import { listLeads } from "../chat";
import { growthWithoutCheck } from "../admin";
import { recentErrors } from "../alerts";
import { isDemoTenant } from "../demo-guard";
import { istDate } from "../clinic/time";
import { allBilling, billState, monthlyPrice, BILL_LABEL, type BillState, type ClinicBilling } from "./billing";
import type { Plan, Tenant } from "../types";

const DAY = 86_400_000;
const ymd = (d: Date) => d.toISOString().slice(0, 10);
const nice = (day: string | null) => (day ? new Date(`${day}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "");

export interface ClinicUsage {
  id: string;
  name: string;
  plan: Plan;
  planLabel: string;
  status: Tenant["status"];
  demo: boolean;
  website: "live" | "offline" | "not published" | "off";
  siteChangesWaiting: boolean;
  logins: number;
  missingRoles: ("reception" | "doctor")[];
  lastSignInAt: string | null;
  appointments7d: number;
  visitsSigned30d: number;
  bills30d: number;
  billed30dInr: number;
  websiteRequests30d: number;
  aiNotesThisMonth: number;
  aiNotesIncluded: number;
  lastActivityAt: string | null;
  health: "active" | "quiet" | "setting_up" | "website_only" | "inactive";
  billing: { state: BillState; label: string; paidUntil: string | null; monthlyInr: number };
}

export const HEALTH_LABEL: Record<ClinicUsage["health"], string> = {
  active: "Active", quiet: "Quiet this week", setting_up: "Setting up", website_only: "Website only", inactive: "Not live",
};

/** Runs fn over items a few at a time (the database pool is small). */
async function inBatches<T, R>(items: T[], size: number, fn: (t: T) => Promise<R>) {
  const out: R[] = [];
  for (let i = 0; i < items.length; i += size) out.push(...(await Promise.all(items.slice(i, i + size).map(fn))));
  return out;
}

export async function clinicUsage(t: Tenant, billing: ClinicBilling | undefined, now = new Date()): Promise<ClinicUsage> {
  const d7 = new Date(now.getTime() - 7 * DAY).toISOString();
  const d30 = new Date(now.getTime() - 30 * DAY).toISOString();
  const end = new Date(now.getTime() + DAY).toISOString();
  const soft = t.modules.tool;
  const [members, appts, visits, bills, bookings, aiNotes, auditRows, demo] = await Promise.all([
    store.listMembershipsForTenant(t.id),
    soft ? store.clinic.listAppointments(t.id, d7, end) : Promise.resolve([]),
    soft ? store.clinic.listSentVisits(t.id, d30, end) : Promise.resolve([]),
    soft ? store.clinic.listInvoices(t.id, d30, end) : Promise.resolve([]),
    store.listBookings({ tenantId: t.id }),
    soft ? store.clinic.getCounter(t.id, `ai_notes:${istDate(now).slice(0, 7)}`) : Promise.resolve(0),
    store.listAudit({ tenantId: t.id }),
    isDemoTenant(t.id),
  ]);
  const logins = (await Promise.all(members.map((m) => store.getLogin(m.loginId)))).filter(Boolean);
  // Owners treat patients too, so only flag a missing doctor when the owner isn't the only one.
  const missingRoles = soft ? (["reception", "doctor"] as const).filter((r) => !members.some((m) => m.role === r)) : [];
  const lastSignInAt = logins.map((l) => l!.lastSignInAt).filter(Boolean).sort().at(-1) ?? null;
  const lastAudit = auditRows.map((a) => a.at).sort().at(-1) ?? null;
  const lastActivityAt = [lastSignInAt, lastAudit].filter(Boolean).sort().at(-1) ?? null;
  const live = isLive(t);
  const activeAppts = appts.filter((a) => a.status !== "cancelled");
  const health: ClinicUsage["health"] =
    t.status !== "approved" ? "inactive"
      : !soft ? "website_only"
        : activeAppts.length > 0 ? "active"
          : now.getTime() - new Date(t.createdAt).getTime() < 14 * DAY ? "setting_up" : "quiet";
  const b = billing ?? { priceInr: null, paidUntil: null, setupFeePaid: false, payments: [], note: "" };
  const state = billState(t, b, now);
  return {
    id: t.id,
    name: publicName(t),
    plan: t.plan,
    planLabel: planLabel(t.plan),
    status: t.status,
    demo,
    website: live ? "live" : t.site.offline && t.site.published ? "offline" : t.modules.website ? "not published" : "off",
    siteChangesWaiting: t.site.pendingReview,
    logins: logins.length,
    missingRoles: [...missingRoles],
    lastSignInAt,
    appointments7d: activeAppts.length,
    visitsSigned30d: visits.length,
    bills30d: bills.filter((i) => i.status !== "void").length,
    billed30dInr: Math.round(bills.filter((i) => i.status !== "void").reduce((s, i) => s + i.totalPaise, 0) / 100),
    websiteRequests30d: bookings.filter((x) => x.receivedAt >= d30).length,
    aiNotesThisMonth: aiNotes,
    aiNotesIncluded: Number.isFinite(PLANS[t.plan]?.aiNotes) ? PLANS[t.plan].aiNotes : 0,
    lastActivityAt,
    health,
    billing: { state, label: BILL_LABEL[state], paidUntil: b.paidUntil, monthlyInr: monthlyPrice(t, b) },
  };
}

export interface Attention { kind: string; tone: "red" | "gold" | "blue"; text: string; href: string; tenantId?: string }

export interface Summary {
  at: string;
  clinics: { total: number; approved: number; inReview: number; onboarding: number; suspended: number; live: number };
  byPlan: { plan: Plan; label: string; clinics: number; mrrInr: number }[];
  mrrInr: number; // paying customers at their monthly price, before GST
  arrInr: number;
  collected30dInr: number;
  collectedThisMonthInr: number;
  overdueInr: number;
  series: { labels: string[]; newClinics: number[]; leads: number[]; websiteRequests: number[]; collectedInr: number[] };
  leadsOpen: number;
  usage: ClinicUsage[];
  attention: Attention[];
}

/** Everything the command centre shows, in one call. */
export async function businessSummary(now = new Date()): Promise<Summary> {
  const errors24h = (await recentErrors()).filter((x) => now.getTime() - new Date(x.at).getTime() < DAY).length;
  const [tenants, billing, leads, allBookings, noCare] = await Promise.all([
    store.listTenants(),
    allBilling(),
    listLeads(),
    store.listBookings({}),
    growthWithoutCheck(now),
  ]);
  const usage = await inBatches(tenants, 3, (t) => clinicUsage(t, billing[t.id], now));
  const byId = new Map(tenants.map((t) => [t.id, t]));
  const customers = usage.filter((u) => u.status === "approved" && !u.demo);

  const byPlan = (Object.keys(PLANS) as Plan[])
    .map((p) => {
      const list = customers.filter((u) => u.plan === p);
      return { plan: p, label: planLabel(p), clinics: list.length, mrrInr: list.reduce((s, u) => s + u.billing.monthlyInr, 0) };
    })
    .filter((r) => r.clinics > 0 || PLANS[r.plan].sold);
  const mrrInr = byPlan.reduce((s, r) => s + r.mrrInr, 0);

  // 30-day series, oldest first, by calendar day (UTC is fine at this scale).
  const days = Array.from({ length: 30 }, (_, i) => ymd(new Date(now.getTime() - (29 - i) * DAY)));
  const count = (dates: string[]) => days.map((d) => dates.filter((x) => x.slice(0, 10) === d).length);
  const payments = Object.values(billing).flatMap((b) => b.payments);
  const collectedByDay = days.map((d) => payments.filter((p) => p.at.slice(0, 10) === d).reduce((s, p) => s + p.amountInr, 0));
  const month = ymd(now).slice(0, 7);

  const attention: Attention[] = [];
  for (const t of tenants) {
    const u = usage.find((x) => x.id === t.id)!;
    if (u.demo) continue;
    const href = `/ops/clinics/${t.id}`;
    if (t.status === "pending_review") attention.push({ kind: "review", tone: "gold", text: `${u.name} is waiting for your approval`, href, tenantId: t.id });
    if (t.site.pendingReview) attention.push({ kind: "site", tone: "gold", text: `${u.name} sent website changes to review`, href: `${href}?tab=website`, tenantId: t.id });
    if (u.billing.state === "overdue") attention.push({ kind: "overdue", tone: "red", text: `${u.name}: subscription overdue since ${nice(u.billing.paidUntil)}`, href: "/ops/billing", tenantId: t.id });
    if (u.billing.state === "not_started") attention.push({ kind: "billing", tone: "gold", text: `${u.name}: no subscription payment recorded yet`, href: "/ops/billing", tenantId: t.id });
    if (u.billing.state === "due_soon") attention.push({ kind: "due", tone: "blue", text: `${u.name}: renews on ${nice(u.billing.paidUntil)}`, href: "/ops/billing", tenantId: t.id });
    if (u.health === "quiet") attention.push({ kind: "quiet", tone: "gold", text: `${u.name} booked no appointments this week. Worth a call`, href, tenantId: t.id });
    if (t.status === "approved" && u.logins === 0) attention.push({ kind: "logins", tone: "red", text: `${u.name} has no Studio login`, href: `${href}?tab=logins`, tenantId: t.id });
    if (t.status === "approved" && u.logins > 0 && u.missingRoles.includes("reception")) attention.push({ kind: "roles", tone: "blue", text: `${u.name} has no reception login yet`, href: `${href}?tab=logins`, tenantId: t.id });
    if (t.status === "approved" && t.modules.website && u.website === "not published") attention.push({ kind: "publish", tone: "blue", text: `${u.name}'s website isn't published yet`, href: `${href}?tab=website`, tenantId: t.id });
    if (u.aiNotesIncluded > 0 && u.aiNotesThisMonth >= u.aiNotesIncluded * 0.9) attention.push({ kind: "ai", tone: "blue", text: `${u.name} used ${u.aiNotesThisMonth} of ${u.aiNotesIncluded} AI notes this month`, href, tenantId: t.id });
  }
  for (const t of noCare) attention.push({ kind: "care", tone: "gold", text: `${publicName(t)}: no care checklist this month`, href: `/ops/clinics/${t.id}?tab=care`, tenantId: t.id });
  if (errors24h) attention.push({ kind: "errors", tone: "red", text: `${errors24h} server error(s) in the last 24 hours`, href: "/ops/settings#errors" });
  const openLeads = leads.filter((l) => !l.done);
  if (openLeads.length) attention.push({ kind: "leads", tone: "red", text: `${openLeads.length} lead(s) from the website chat to call`, href: "/ops/leads" });
  const order = { red: 0, gold: 1, blue: 2 } as const;
  attention.sort((a, b) => order[a.tone] - order[b.tone]);

  const realBookings = allBookings.filter((b) => !usage.find((u) => u.id === b.tenantId)?.demo);
  return {
    at: now.toISOString(),
    clinics: {
      total: tenants.length,
      approved: customers.length,
      inReview: tenants.filter((t) => t.status === "pending_review").length,
      onboarding: tenants.filter((t) => t.status === "draft" || t.status === "changes_requested").length,
      suspended: tenants.filter((t) => t.status === "suspended").length,
      live: usage.filter((u) => u.website === "live" && !u.demo).length,
    },
    byPlan,
    mrrInr,
    arrInr: mrrInr * 12,
    collected30dInr: collectedByDay.reduce((s, n) => s + n, 0),
    collectedThisMonthInr: payments.filter((p) => p.at.slice(0, 7) === month).reduce((s, p) => s + p.amountInr, 0),
    overdueInr: customers.filter((u) => u.billing.state === "overdue").reduce((s, u) => s + u.billing.monthlyInr, 0),
    series: {
      labels: days.map((d) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short" })),
      newClinics: count(tenants.filter((t) => !usage.find((u) => u.id === t.id)?.demo).map((t) => t.createdAt)),
      leads: count(leads.map((l) => l.at)),
      websiteRequests: count(realBookings.map((b) => b.receivedAt)),
      collectedInr: collectedByDay,
    },
    leadsOpen: openLeads.length,
    usage: usage.sort((a, b) => Number(a.demo) - Number(b.demo) || a.name.localeCompare(b.name)),
    attention: attention.filter((a) => !a.tenantId || byId.has(a.tenantId)),
  };
}

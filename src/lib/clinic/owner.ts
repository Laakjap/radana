// The owner's view: money in, money due, patients seen, no-shows, each doctor's numbers,
// where patients came from, plan usage, and recent activity (never patient names).
import { store } from "../store";
import type { ClinicContext } from "../auth/clinic-scope";
import { requireAbility } from "./access";
import { treatingDoctors } from "./staff";
import { chairLimit } from "./settings";
import { AI_NOTES_PER_MONTH } from "./ai-notes";
import { addDays, dayRange, istDate } from "./time";
import type { AppointmentSource } from "./types";

export type Period = "today" | "week" | "month";
export const PERIOD_LABEL: Record<Period, string> = { today: "Today", week: "Last 7 days", month: "This month" };

export function periodRange(period: Period, now = new Date()) {
  const today = istDate(now);
  const start = period === "today" ? today : period === "week" ? addDays(today, -6) : `${today.slice(0, 8)}01`;
  return { from: dayRange(start).from, to: dayRange(today).to, start, end: today };
}

export const SOURCE_LABEL: Record<AppointmentSource, string> = { website: "Website", ai_call: "AI receptionist", desk: "Phone or desk", walk_in: "Walk-in" };

export async function ownerSummary(ctx: ClinicContext, periodIn: unknown, now = new Date()) {
  requireAbility(ctx, "settings");
  const period: Period = periodIn === "week" || periodIn === "month" ? periodIn : "today";
  const { from, to } = periodRange(period, now);
  const id = ctx.tenant.id;
  const [appts, pays, bills, open, doctors, chairs, staff, newPatients, aiUsed, log] = await Promise.all([
    store.clinic.listAppointments(id, from, to), store.clinic.listPaymentsBetween(id, from, to), store.clinic.listInvoices(id, from, to),
    store.clinic.listOpenInvoices(id), treatingDoctors(ctx), store.clinic.listChairs(id), store.listMembershipsForTenant(id),
    store.clinic.countNewPatients(id, from, to), store.clinic.getCounter(id, `ai_notes:${istDate(now).slice(0, 7)}`), store.listAudit({ tenantId: id }),
  ]);
  const live = appts.filter((a) => a.status !== "cancelled");
  const done = live.filter((a) => a.status === "done");
  const noShow = live.filter((a) => a.status === "no_show");
  const visitByAppt = new Map<string, Awaited<ReturnType<typeof store.clinic.getVisitByAppointment>>>();
  for (const a of done) visitByAppt.set(a.id, await store.clinic.getVisitByAppointment(a.id));
  const billByVisit = new Map(bills.filter((b) => b.status !== "void" && b.visitId).map((b) => [b.visitId!, b]));

  const byDoctor = doctors.map((d) => {
    const mine = live.filter((a) => a.doctorLoginId === d.loginId);
    const seen = mine.filter((a) => a.status === "done");
    const visits = seen.map((a) => visitByAppt.get(a.id)).filter(Boolean);
    return {
      name: d.name,
      seen: seen.length,
      noShow: mine.filter((a) => a.status === "no_show").length,
      billedPaise: visits.reduce((s, v) => s + (billByVisit.get(v!.id)?.totalPaise ?? 0), 0),
      signed: visits.filter((v) => v!.status === "signed").length,
    };
  });
  const sources = (Object.keys(SOURCE_LABEL) as AppointmentSource[]).map((k) => ({ key: k, label: SOURCE_LABEL[k], n: live.filter((a) => a.source === k).length }));
  const limit = chairLimit(ctx.tenant);
  return {
    period,
    collectedPaise: pays.reduce((s, p) => s + p.amountPaise, 0),
    billedPaise: bills.filter((b) => b.status !== "void").reduce((s, b) => s + b.totalPaise, 0),
    duePaise: open.reduce((s, b) => s + b.totalPaise - b.paidPaise, 0),
    duePatients: new Set(open.filter((b) => b.totalPaise > b.paidPaise).map((b) => b.patientId)).size,
    appointments: live.length,
    seen: done.length,
    noShows: noShow.length,
    noShowRate: live.length ? Math.round((noShow.length / live.length) * 100) : 0,
    walkIns: live.filter((a) => a.source === "walk_in").length,
    newPatients,
    byDoctor,
    sources,
    usage: {
      chairs: { used: chairs.filter((c) => c.active).length, limit: Number.isFinite(limit) ? limit : null },
      aiNotes: { used: aiUsed, limit: AI_NOTES_PER_MONTH(ctx.tenant.plan) },
      people: staff.length,
    },
    activity: log.filter((e) => !/^Signed (in|out)/.test(e.action)).slice(0, 15).map((e) => ({ at: e.at, who: e.actorLabel, what: e.action })),
  };
}

/** What the owner still has to do before the clinic runs smoothly. Empty when all done. */
export async function setupChecklist(ctx: ClinicContext) {
  requireAbility(ctx, "settings");
  const id = ctx.tenant.id;
  const [chairs, prices, members] = await Promise.all([store.clinic.listChairs(id), store.clinic.listPriceItems(id), store.listMembershipsForTenant(id)]);
  const logins = await Promise.all(members.map((m) => store.getLogin(m.loginId)));
  const unnamed = logins.filter((l) => l && !l.name?.trim()).length;
  const priced = prices.filter((p) => p.active && p.pricePaise > 0).length;
  const steps = [
    { key: "chairs", done: chairs.some((c) => c.active), label: "Add your chairs", hint: "The calendar has one column per chair.", href: "/studio/settings#chairs" },
    { key: "prices", done: priced > 0, label: "Set your prices", hint: prices.length ? `${prices.length - priced} treatments still at ₹0.` : "Doctors and reception pick treatments from this list.", href: "/studio/settings#prices" },
    { key: "team", done: members.length > 1, label: "Add your reception and doctors", hint: "Everyone gets their own login.", href: "/studio/settings#team" },
    { key: "names", done: unnamed === 0, label: "Add everyone's name", hint: `${unnamed} login${unnamed === 1 ? " shows" : "s show"} an email instead of a name.`, href: "/studio/settings#team" },
    { key: "site", done: !!ctx.tenant.site.published, label: "Publish your website", hint: "Booking requests from the site land on Today.", href: "/studio/site" },
  ];
  return steps.filter((s) => !s.done);
}

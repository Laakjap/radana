// Enquiry funnel for the owner (feature "funnel"): where patients come from, how many
// get booked and actually come, and who needs a follow-up call today.
// Built only from what Radana already records. Phone calls count only when reception
// books them; missed calls aren't visible until the AI receptionist exists.
import { store } from "../store";
import type { ClinicContext } from "../auth/clinic-scope";
import { requireAbility } from "./access";
import { istDate, istParts, niceDate } from "./time";
import type { AppointmentSource } from "./types";

const DAY = 86_400_000;
export const PERIODS = { week: 7, month: 30, quarter: 90 } as const;
export type Period = keyof typeof PERIODS;

export const SOURCE_LABEL: Record<AppointmentSource, string> = {
  website: "Website booking", walk_in: "Walk-in", desk: "Phone or desk", ai_call: "AI receptionist",
};

export interface FollowUp { kind: "request" | "no_show" | "next_visit"; patientName: string; phone: string; detail: string; href: string }

export async function funnel(ctx: ClinicContext, periodIn: unknown, now = new Date()) {
  requireAbility(ctx, "settings");
  const period: Period = (Object.keys(PERIODS) as Period[]).includes(periodIn as Period) ? (periodIn as Period) : "month";
  const from = new Date(now.getTime() - PERIODS[period] * DAY).toISOString();
  const nowIso = now.toISOString();
  const [requests, appts, visits, bills] = await Promise.all([
    store.listBookings({ tenantId: ctx.tenant.id }),
    store.clinic.listAppointments(ctx.tenant.id, from, new Date(now.getTime() + 60 * DAY).toISOString()),
    store.clinic.listSentVisits(ctx.tenant.id, new Date(now.getTime() - 120 * DAY).toISOString(), nowIso),
    store.clinic.listInvoices(ctx.tenant.id, from, nowIso),
  ]);

  const reqs = requests.filter((r) => r.receivedAt >= from);
  const past = appts.filter((a) => a.start >= from && a.start <= nowIso);
  const cameStatuses = new Set(["done", "in_chair"]);
  const came = past.filter((a) => cameStatuses.has(a.status));
  const noShow = past.filter((a) => a.status === "no_show");
  const cancelled = past.filter((a) => a.status === "cancelled");

  const stages = [
    { label: "Website requests", value: reqs.length, note: "booking form and \u201cAsk us\u201d chat" },
    { label: "Booked from requests", value: reqs.filter((r) => r.status === "booked").length, note: "put on the calendar" },
    { label: "Appointments due", value: past.length - cancelled.length, note: "all sources, not cancelled" },
    { label: "Came in", value: came.length, note: "seen in the chair" },
    { label: "Billed", value: bills.filter((b) => b.status !== "void").length, note: "bills made" },
  ];

  const sources = (Object.keys(SOURCE_LABEL) as AppointmentSource[]).map((s) => {
    const list = past.filter((a) => a.source === s && a.status !== "cancelled");
    const c = list.filter((a) => cameStatuses.has(a.status)).length;
    return { source: s, label: SOURCE_LABEL[s], booked: list.length, came: c, rate: list.length ? Math.round((c / list.length) * 100) : null };
  }).filter((x) => x.booked > 0 || x.source !== "ai_call");

  // Who to call today, at most 30.
  const follow: FollowUp[] = [];
  for (const r of reqs.filter((r) => r.status === "new" || r.status === "contacted").slice(0, 10)) {
    follow.push({ kind: "request", patientName: r.name, phone: r.phone, detail: `Website request ${niceDate(istParts(r.receivedAt).date)}${r.need ? ` · ${r.need}` : ""}, not booked`, href: "/studio/today" });
  }
  const futureByPatient = new Set(appts.filter((a) => a.start > nowIso && a.status === "booked").map((a) => a.patientId));
  for (const a of noShow.filter((a) => !futureByPatient.has(a.patientId)).slice(0, 10)) {
    const p = await store.clinic.getPatient(a.patientId);
    if (p) follow.push({ kind: "no_show", patientName: p.name, phone: p.phone, detail: `Missed ${niceDate(istParts(a.start).date)}${a.reason ? ` · ${a.reason}` : ""}, not rebooked`, href: `/studio/patients/${p.id}` });
  }
  const today = istDate(now);
  for (const v of visits.filter((v) => v.nextVisit && v.sentAt)) {
    if (follow.length >= 30) break;
    const due = istDate(new Date(new Date(v.sentAt!).getTime() + v.nextVisit!.inDays * DAY));
    const soon = istDate(new Date(now.getTime() + 7 * DAY));
    if (due > soon || futureByPatient.has(v.patientId)) continue;
    const p = await store.clinic.getPatient(v.patientId);
    if (p) follow.push({ kind: "next_visit", patientName: p.name, phone: p.phone, detail: `${v.nextVisit!.reason || "Next visit"} ${due < today ? `was due ${niceDate(due)}` : `due ${niceDate(due)}`}, not booked`, href: `/studio/patients/${p.id}` });
  }

  return {
    period, days: PERIODS[period], stages, sources, follow,
    noShows: noShow.length, cancelled: cancelled.length,
    requestsOpen: reqs.filter((r) => r.status === "new" || r.status === "contacted").length,
  };
}

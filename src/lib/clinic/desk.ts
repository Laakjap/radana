// The front desk: the day's calendar by chair, booking, walk-ins, check-in,
// no-shows, rescheduling, and turning website / AI-call requests into appointments.
import { store } from "../store";
import { HttpError } from "../auth/errors";
import { audit, loginActor, type Actor } from "../tenants";
import type { ClinicContext } from "../auth/clinic-scope";
import type { BookingRequest } from "../types";
import { can, requireAbility, requireTool } from "./access";
import { treatingDoctors } from "./staff";
import { createPatient, patientsByIds, type PatientInput } from "./patients";
import type { Appointment, AppointmentSource, AppointmentStatus } from "./types";
import { dayRange, istDate, istToIso, istParts, DATE_RE, TIME_RE } from "./time";

const bad = (m: string): never => { throw new HttpError(422, m); };
const clean = (v: unknown, n: number) => String(v ?? "").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim().slice(0, n);

// Allowed status moves. Undo is allowed for mistakes at the desk (no-show / cancelled back to booked).
const MOVES: Record<AppointmentStatus, AppointmentStatus[]> = {
  booked: ["checked_in", "in_chair", "no_show", "cancelled"],
  checked_in: ["in_chair", "booked", "cancelled"],
  in_chair: ["done", "checked_in"],
  done: ["in_chair"],
  no_show: ["booked"],
  cancelled: ["booked"],
};
export const canMoveAppointment = (from: AppointmentStatus, to: AppointmentStatus) => MOVES[from].includes(to);
export const STATUS_LABEL: Record<AppointmentStatus, string> = {
  booked: "Booked", checked_in: "Checked in", in_chair: "In chair", done: "Done", no_show: "No-show", cancelled: "Cancelled",
};
const BLOCKING: AppointmentStatus[] = ["booked", "checked_in", "in_chair"];

export interface SlotInput { date?: unknown; time?: unknown; minutes?: unknown; chairId?: unknown; doctorLoginId?: unknown; reason?: unknown }

async function slot(ctx: ClinicContext, input: SlotInput, ignoreId?: string) {
  const date = String(input.date ?? "");
  const time = String(input.time ?? "");
  if (!DATE_RE.test(date)) bad("Choose a date.");
  if (!TIME_RE.test(time)) bad("Choose a time.");
  const minutes = Number(input.minutes ?? 30);
  if (!Number.isInteger(minutes) || minutes < 5 || minutes > 480) bad("Length must be between 5 minutes and 8 hours.");
  const chairId = input.chairId ? String(input.chairId) : null;
  const doctorLoginId = input.doctorLoginId ? String(input.doctorLoginId) : null;
  if (chairId) {
    const chair = (await store.clinic.listChairs(ctx.tenant.id)).find((c) => c.id === chairId && c.active);
    if (!chair) bad("Choose one of your chairs.");
  }
  if (doctorLoginId && !(await treatingDoctors(ctx)).some((d) => d.loginId === doctorLoginId)) bad("Choose one of your doctors.");
  const start = istToIso(date, time);
  const end = Date.parse(start) + minutes * 60_000;
  // Same chair or same doctor at the same time is refused.
  const { from, to } = dayRange(date);
  const clash = (await store.clinic.listAppointments(ctx.tenant.id, from, to)).find((a) =>
    a.id !== ignoreId && BLOCKING.includes(a.status) &&
    ((chairId && a.chairId === chairId) || (doctorLoginId && a.doctorLoginId === doctorLoginId)) &&
    Date.parse(a.start) < end && Date.parse(a.start) + a.minutes * 60_000 > Date.parse(start));
  if (clash) {
    const t = istParts(clash.start).time;
    bad(`${clash.chairId === chairId && chairId ? "That chair" : "That doctor"} already has an appointment at ${t}. Pick another time.`);
  }
  return { start, minutes, chairId, doctorLoginId, reason: clean(input.reason, 120) };
}

async function ownPatient(ctx: ClinicContext, id: string) {
  const p = await store.clinic.getPatient(id);
  if (!p || p.tenantId !== ctx.tenant.id) throw new HttpError(404, "Patient not found.");
  return p;
}
async function ownAppointment(ctx: ClinicContext, id: string) {
  const a = await store.clinic.getAppointment(id);
  if (!a || a.tenantId !== ctx.tenant.id) throw new HttpError(404, "Not found.");
  return a;
}

/** Books an existing patient, or a new one from `patient`. */
export async function book(ctx: ClinicContext, input: SlotInput & { patientId?: unknown; patient?: PatientInput; source?: AppointmentSource; bookingRequestId?: string | null; actor?: Actor }) {
  requireAbility(ctx, "desk");
  const s = await slot(ctx, input);
  const source = input.source ?? "desk";
  const patient = input.patientId ? await ownPatient(ctx, String(input.patientId)) : await createPatient(ctx, input.patient ?? {}, source, input.actor);
  const a = await store.clinic.addAppointment({
    tenantId: ctx.tenant.id, patientId: patient.id, ...s, status: "booked", source, bookingRequestId: input.bookingRequestId ?? null, checkedInAt: null,
  });
  await audit(ctx.tenant.id, input.actor ?? loginActor(ctx.login), `Booked ${patient.code} for ${istParts(a.start).date} ${istParts(a.start).time}`);
  return a;
}

/** A walk-in: booked now and checked in straight away. */
export async function walkIn(ctx: ClinicContext, input: SlotInput & { patientId?: unknown; patient?: PatientInput }, now = new Date()) {
  requireAbility(ctx, "desk");
  const p = istParts(now.toISOString());
  const rounded = `${p.time.slice(0, 3)}${String(Math.floor(Number(p.time.slice(3)) / 5) * 5).padStart(2, "0")}`;
  const a = await book(ctx, { ...input, date: p.date, time: rounded, source: "walk_in" });
  return store.clinic.updateAppointment(a.id, { status: "checked_in", checkedInAt: now.toISOString() });
}

export async function setStatus(ctx: ClinicContext, id: string, statusIn: unknown, now = new Date()) {
  requireTool(ctx);
  const a = await ownAppointment(ctx, id);
  const to = String(statusIn) as AppointmentStatus;
  if (!(to in MOVES)) bad("Unknown status.");
  const desk = can(ctx.membership.role, "desk");
  // Doctors move their own patients into the chair and finish them; everything else is the desk's.
  const doctorOk = can(ctx.membership.role, "clinical") && (to === "in_chair" || to === "done") && (!a.doctorLoginId || a.doctorLoginId === ctx.login.id);
  if (!desk && !doctorOk) throw new HttpError(403, "Your login doesn't have access to this.");
  if (a.status === to) return a;
  if (!canMoveAppointment(a.status, to)) bad(`An appointment can't go from ${STATUS_LABEL[a.status]} to ${STATUS_LABEL[to]}.`);
  const patch: Partial<Appointment> = { status: to };
  if (to === "checked_in" && !a.checkedInAt) patch.checkedInAt = now.toISOString();
  if (to === "in_chair" && !a.doctorLoginId && can(ctx.membership.role, "clinical")) patch.doctorLoginId = ctx.login.id;
  const r = await store.clinic.updateAppointment(id, patch);
  const p = await store.clinic.getPatient(a.patientId);
  await audit(ctx.tenant.id, loginActor(ctx.login), `${STATUS_LABEL[to]}: ${p?.code ?? "patient"}`);
  return r;
}

export async function reschedule(ctx: ClinicContext, id: string, input: SlotInput) {
  requireAbility(ctx, "desk");
  const a = await ownAppointment(ctx, id);
  if (!BLOCKING.includes(a.status) && a.status !== "no_show" && a.status !== "cancelled") bad("A finished visit can't be moved.");
  const s = await slot(ctx, { reason: a.reason, ...input }, id);
  const r = await store.clinic.updateAppointment(id, { ...s, status: a.status === "checked_in" || a.status === "in_chair" ? a.status : "booked" });
  const p = await store.clinic.getPatient(a.patientId);
  await audit(ctx.tenant.id, loginActor(ctx.login), `Moved ${p?.code ?? "patient"} to ${istParts(r.start).date} ${istParts(r.start).time}`);
  return r;
}

/** Everything the Today screen needs for one IST day. Reception and doctors get no clinical notes here. */
export async function dayView(ctx: ClinicContext, dateIn?: unknown, now = new Date()) {
  requireTool(ctx);
  if (!can(ctx.membership.role, "desk") && !can(ctx.membership.role, "clinical")) throw new HttpError(403, "Your login doesn't have access to this.");
  const date = DATE_RE.test(String(dateIn ?? "")) ? String(dateIn) : istDate(now);
  const { from, to } = dayRange(date);
  const [chairs, doctors, appts] = await Promise.all([
    store.clinic.listChairs(ctx.tenant.id), treatingDoctors(ctx), store.clinic.listAppointments(ctx.tenant.id, from, to),
  ]);
  const patients = await patientsByIds(ctx, appts.map((a) => a.patientId));
  return {
    date,
    chairs: chairs.filter((c) => c.active),
    doctors,
    appointments: appts.map((a) => {
      const p = patients.get(a.patientId);
      return {
        ...a, time: istParts(a.start).time,
        patient: p ? { id: p.id, code: p.code, name: p.name, phone: p.phone, medicalAlerts: p.medicalAlerts } : null,
      };
    }),
  };
}

// ---- Website and AI-call requests ----

export async function openRequests(ctx: ClinicContext) {
  requireAbility(ctx, "desk");
  const all = await store.listBookings({ tenantId: ctx.tenant.id });
  return all.filter((b) => b.status === "new" || b.status === "contacted");
}

/** Puts a request on the calendar: finds the patient by phone (or adds them), books, marks the request booked. */
export async function acceptRequest(ctx: ClinicContext, bookingId: string, input: SlotInput & { patientId?: unknown }) {
  requireAbility(ctx, "desk");
  const b = await store.getBooking(bookingId);
  if (!b || b.tenantId !== ctx.tenant.id) throw new HttpError(404, "Not found.");
  if (b.status === "booked" || b.status === "closed") bad("This request is already dealt with.");
  const source: AppointmentSource = b.source === "dantya" ? "ai_call" : "website";
  let patientId = input.patientId ? String(input.patientId) : "";
  if (!patientId) {
    const same = await store.clinic.findPatientsByPhone(ctx.tenant.id, b.phone);
    if (same.length === 1) patientId = same[0].id;
  }
  const a = await book(ctx, {
    ...input, reason: input.reason || b.need, source, bookingRequestId: b.id,
    ...(patientId ? { patientId } : { patient: { name: b.name, phone: b.phone } }),
  });
  if (b.status === "new") await store.setBookingStatus(b.id, "contacted");
  await store.setBookingStatus(b.id, "booked");
  return a;
}

export async function closeRequest(ctx: ClinicContext, bookingId: string) {
  requireAbility(ctx, "desk");
  const b = await store.getBooking(bookingId);
  if (!b || b.tenantId !== ctx.tenant.id) throw new HttpError(404, "Not found.");
  if (b.status === "closed") return;
  await store.setBookingStatus(b.id, "closed");
  await audit(ctx.tenant.id, loginActor(ctx.login), "Closed a booking request");
}

export const requestSourceLabel = (b: Pick<BookingRequest, "source">) => (b.source === "dantya" ? "AI receptionist" : b.source === "desk" ? "Desk" : "Website");

// The doctor's side of a visit: notes, teeth, treatment done, plan, next visit,
// and the handoff to reception. Reception sees the handoff without clinical notes.
import { store } from "../store";
import { HttpError } from "../auth/errors";
import { audit, loginActor } from "../tenants";
import type { ClinicContext } from "../auth/clinic-scope";
import { can, requireAbility, requireTool } from "./access";
import { setStatus } from "./desk";
import { NOTE_FIELDS, type Visit, type VisitNotes, type VisitItem, type ToothNote, type NextVisit } from "./types";
import { AI_NOTES_PER_MONTH, MAX_PIECE_BYTES, MAX_TRANSCRIPT, aiNotesOn, draftNotes, matchTreatments, transcribe } from "./ai-notes";
import { dayRange, istDate } from "./time";
import { cleanRx, rememberMedicines } from "./rx";

const bad = (m: string): never => { throw new HttpError(422, m); };
const clean = (v: unknown, n: number) => String(v ?? "").replace(/<[^>]*>/g, "").replace(/[ \t]+/g, " ").trim().slice(0, n);
export const emptyNotes = (): VisitNotes => ({ complaint: "", findings: "", xray: "", diagnosis: "", doneToday: "", medicines: "", advice: "" });

async function ownAppointment(ctx: ClinicContext, id: string) {
  const a = await store.clinic.getAppointment(id);
  if (!a || a.tenantId !== ctx.tenant.id) throw new HttpError(404, "Not found.");
  return a;
}
async function ownVisit(ctx: ClinicContext, id: string) {
  const v = await store.clinic.getVisit(id);
  if (!v || v.tenantId !== ctx.tenant.id) throw new HttpError(404, "Not found.");
  return v;
}
/** The visit's doctor or the owner may write; other doctors may read only. */
function mayWrite(ctx: ClinicContext, v: Visit) {
  requireAbility(ctx, "clinical");
  if (ctx.membership.role !== "owner" && v.doctorLoginId && v.doctorLoginId !== ctx.login.id) throw new HttpError(403, "This is another doctor's visit.");
  if (v.status === "signed") bad("These notes are signed and can't be changed.");
}

/** Opens (or creates) the visit for an appointment and puts the patient in the chair. */
export async function openVisit(ctx: ClinicContext, appointmentId: string) {
  requireAbility(ctx, "clinical");
  const a = await ownAppointment(ctx, appointmentId);
  if (a.status === "cancelled" || a.status === "no_show") bad("This appointment was cancelled or missed. Ask reception to restore it first.");
  let v = await store.clinic.getVisitByAppointment(a.id);
  if (!v) {
    if (ctx.membership.role !== "owner" && a.doctorLoginId && a.doctorLoginId !== ctx.login.id) throw new HttpError(403, "This patient is booked with another doctor.");
    if (a.status === "booked" || a.status === "checked_in") await setStatus(ctx, a.id, "in_chair");
    v = await store.clinic.addVisit({
      tenantId: ctx.tenant.id, appointmentId: a.id, patientId: a.patientId, doctorLoginId: a.doctorLoginId ?? ctx.login.id,
      status: "draft", signedAt: null, notes: emptyNotes(), teeth: [], items: [], plan: "", nextVisit: null, deskNote: "",
      transcript: "", aiUsed: false, sentAt: null, deskDoneAt: null,
    });
  }
  const p = await store.clinic.getPatient(a.patientId);
  await audit(ctx.tenant.id, loginActor(ctx.login), `Opened visit notes for ${p?.code ?? "a patient"}`);
  return { visit: v, appointment: a, patient: p! };
}

export interface VisitInput { notes?: Partial<Record<keyof VisitNotes, unknown>>; rx?: unknown; teeth?: unknown; items?: unknown; plan?: unknown; nextVisit?: unknown; deskNote?: unknown }

async function fields(ctx: ClinicContext, input: VisitInput, v: Visit) {
  const out: Partial<Visit> = {};
  if (input.notes) {
    const n = emptyNotes();
    for (const k of NOTE_FIELDS) n[k] = clean(input.notes[k], 1500);
    out.notes = n;
  }
  // Prescription lines live inside notes: keep the saved ones unless new ones are sent.
  if (input.rx !== undefined || out.notes) {
    const rx = input.rx !== undefined ? cleanRx(input.rx) : (v.notes.rx ?? []);
    out.notes = { ...(out.notes ?? v.notes), rx };
  }
  if (input.teeth !== undefined) {
    if (!Array.isArray(input.teeth)) bad("Teeth must be a list.");
    out.teeth = (input.teeth as Record<string, unknown>[]).slice(0, 32).map((t): ToothNote => ({ tooth: clean(t?.tooth, 2), note: clean(t?.note, 120) }))
      .filter((t) => { if (!/^[1-8][1-8]$/.test(t.tooth)) bad(`"${t.tooth}" isn't a tooth number. Use FDI numbers like 36.`); return true; });
  }
  if (input.items !== undefined) {
    if (!Array.isArray(input.items)) bad("Treatment must be a list.");
    const list = await store.clinic.listPriceItems(ctx.tenant.id);
    out.items = (input.items as Record<string, unknown>[]).slice(0, 30).map((it): VisitItem => {
      const p = list.find((x) => x.id === String(it?.priceItemId ?? ""));
      if (!p) bad("Pick treatment from the clinic's price list.");
      const qty = Number(it?.qty ?? 1);
      if (!Number.isInteger(qty) || qty < 1 || qty > 32) bad("Quantity must be 1 to 32.");
      const tooth = clean(it?.tooth, 2);
      if (tooth && !/^[1-8][1-8]$/.test(tooth)) bad(`"${tooth}" isn't a tooth number.`);
      return { priceItemId: p!.id, name: p!.name, pricePaise: p!.pricePaise, taxPct: p!.taxPct, qty, tooth };
    });
  }
  if (input.plan !== undefined) out.plan = clean(input.plan, 1000);
  if (input.deskNote !== undefined) out.deskNote = clean(input.deskNote, 300);
  if (input.nextVisit !== undefined) {
    const nv = input.nextVisit as Record<string, unknown> | null;
    if (!nv) out.nextVisit = null;
    else {
      const inDays = Number(nv.inDays), minutes = Number(nv.minutes ?? 30);
      if (!Number.isInteger(inDays) || inDays < 1 || inDays > 365) bad("Next visit: choose how many days from now.");
      if (!Number.isInteger(minutes) || minutes < 5 || minutes > 480) bad("Next visit: choose a length.");
      out.nextVisit = { inDays, minutes, withSameDoctor: nv.withSameDoctor !== false, reason: clean(nv.reason, 120) } as NextVisit;
    }
  }
  return out;
}

export async function saveVisit(ctx: ClinicContext, id: string, input: VisitInput) {
  const v = await ownVisit(ctx, id);
  mayWrite(ctx, v);
  return store.clinic.updateVisit(id, await fields(ctx, input, v));
}

/** Signs the notes (they can't change after this), deletes the transcript, and hands the visit to reception. */
export async function signAndSend(ctx: ClinicContext, id: string, input: VisitInput, now = new Date()) {
  const v = await ownVisit(ctx, id);
  mayWrite(ctx, v);
  const f = await fields(ctx, input, v);
  const notes = f.notes ?? v.notes;
  if (!NOTE_FIELDS.some((k) => notes[k]?.trim()) && !(notes.rx ?? []).length && !(f.items ?? v.items).length) bad("Write at least one line of notes, or add the treatment done, before sending.");
  await rememberMedicines(ctx.tenant.id, notes.rx ?? []);
  await store.clinic.updateVisit(id, { ...f, transcript: "" });
  const r = await store.clinic.updateVisit(id, { status: "signed", signedAt: now.toISOString(), sentAt: now.toISOString() });
  const a = await store.clinic.getAppointment(v.appointmentId);
  if (a && a.status !== "done") {
    if (a.status === "booked" || a.status === "checked_in") await store.clinic.updateAppointment(a.id, { status: "in_chair" });
    await store.clinic.updateAppointment(a.id, { status: "done" });
  }
  const p = await store.clinic.getPatient(v.patientId);
  await audit(ctx.tenant.id, loginActor(ctx.login), `Signed visit notes for ${p?.code ?? "a patient"} and sent to reception`);
  return r;
}

// ---- AI notes ----

const monthKey = (now: Date) => `ai_notes:${istDate(now).slice(0, 7)}`;

export async function aiNotesStatus(ctx: ClinicContext, now = new Date()) {
  requireTool(ctx);
  const limit = AI_NOTES_PER_MONTH(ctx.tenant.plan);
  const used = await store.clinic.getCounter(ctx.tenant.id, monthKey(now));
  return { on: aiNotesOn(), used, limit };
}

/** One piece (up to ~25 s) of the recording: transcribed and added to the visit's transcript. The audio isn't kept. */
export async function addAudioPiece(ctx: ClinicContext, id: string, audio: Blob | null, consent: boolean) {
  const v = await ownVisit(ctx, id);
  mayWrite(ctx, v);
  if (!consent) bad("Ask the patient first, and tick that they agreed to the recording.");
  if (!aiNotesOn()) throw new HttpError(503, "AI notes aren't switched on yet. Type the notes instead.");
  if (!audio || !audio.size) bad("No sound was recorded.");
  if (audio!.size > MAX_PIECE_BYTES) bad("That piece is too long.");
  if (v.transcript.length >= MAX_TRANSCRIPT) bad("The recording is at its limit (about 40 minutes). Stop and draft the notes.");
  const type = audio!.type || "audio/webm";
  const ext = type.includes("mp4") || type.includes("m4a") ? "m4a" : type.includes("ogg") ? "ogg" : type.includes("wav") ? "wav" : "webm";
  const text = await transcribe(audio!, `piece.${ext}`);
  if (!text) return { added: 0, total: v.transcript.length };
  const transcript = `${v.transcript}${v.transcript ? "\n" : ""}${text}`.slice(0, MAX_TRANSCRIPT);
  await store.clinic.updateVisit(id, { transcript });
  return { added: text.length, total: transcript.length };
}

/** Claude turns the transcript into draft notes, merged into empty fields only (the doctor's own typing wins). */
export async function draftFromTranscript(ctx: ClinicContext, id: string, now = new Date()) {
  const v = await ownVisit(ctx, id);
  mayWrite(ctx, v);
  if (!v.transcript.trim()) bad("Nothing recorded yet. Record the consult first, or type the notes.");
  const { used, limit } = await aiNotesStatus(ctx, now);
  if (!v.aiUsed && limit === 0) throw new HttpError(403, "AI notes come with the Advanced plan. Type the notes, or ask Radana to move you to Advanced.");
  if (!v.aiUsed && used >= limit) throw new HttpError(429, `This month's ${limit} AI notes are used up. Type the notes, or ask Radana for more.`);
  const [a, p, list] = await Promise.all([store.clinic.getAppointment(v.appointmentId), store.clinic.getPatient(v.patientId), store.clinic.listPriceItems(ctx.tenant.id)]);
  const d = await draftNotes(v.transcript, { reason: a?.reason ?? "", alerts: p?.medicalAlerts ?? "" });
  const notes = { ...v.notes };
  for (const k of NOTE_FIELDS) if (!notes[k]?.trim() && d.notes[k]) notes[k] = d.notes[k];
  const teeth = [...v.teeth];
  for (const t of d.teeth) if (!teeth.some((x) => x.tooth === t.tooth)) teeth.push(t);
  const suggested = matchTreatments(d.treatments, list).filter((pi) => !v.items.some((i) => i.priceItemId === pi.id));
  if (!v.aiUsed) await store.clinic.bumpCounter(ctx.tenant.id, monthKey(now));
  const r = await store.clinic.updateVisit(id, { notes, teeth, aiUsed: true });
  await audit(ctx.tenant.id, loginActor(ctx.login), `Drafted visit notes with AI for ${p?.code ?? "a patient"}`);
  return { visit: r, suggested: suggested.map((s) => ({ priceItemId: s.id, name: s.name })) };
}

// ---- Reception's view of handoffs (no clinical notes) ----

export async function handoffs(ctx: ClinicContext, now = new Date()) {
  requireAbility(ctx, "desk");
  const { from, to } = dayRange(istDate(now));
  const sent = await store.clinic.listSentVisits(ctx.tenant.id, new Date(Date.parse(from) - 6 * 86_400_000).toISOString(), to);
  const open = sent.filter((v) => !v.deskDoneAt);
  const out = [];
  for (const v of open) {
    const p = await store.clinic.getPatient(v.patientId);
    const doc = v.doctorLoginId ? await store.getLogin(v.doctorLoginId) : null;
    out.push({
      id: v.id, sentAt: v.sentAt!, items: v.items, nextVisit: v.nextVisit, deskNote: v.deskNote, doctorLoginId: v.doctorLoginId,
      doctor: doc ? doc.name || doc.email.split("@")[0] : "", patient: p ? { id: p.id, code: p.code, name: p.name, phone: p.phone } : null,
      totalPaise: v.items.reduce((s, i) => s + Math.round(i.pricePaise * i.qty * (1 + i.taxPct / 100)), 0),
    });
  }
  return out;
}

export async function markDeskDone(ctx: ClinicContext, id: string, now = new Date()) {
  requireAbility(ctx, "desk");
  const v = await ownVisit(ctx, id);
  if (!v.sentAt) bad("The doctor hasn't sent this yet.");
  await store.clinic.updateVisit(id, { deskDoneAt: now.toISOString() });
  const p = await store.clinic.getPatient(v.patientId);
  await audit(ctx.tenant.id, loginActor(ctx.login), `Finished the desk work for ${p?.code ?? "a patient"}'s visit`);
}

/** A patient's past visits. Doctors and the owner see notes; reception sees only that a visit happened. */
export async function patientVisits(ctx: ClinicContext, patientId: string) {
  requireAbility(ctx, "patients");
  const p = await store.clinic.getPatient(patientId);
  if (!p || p.tenantId !== ctx.tenant.id) throw new HttpError(404, "Not found.");
  const vs = await store.clinic.listPatientVisits(patientId);
  const clinical = can(ctx.membership.role, "clinical");
  return vs.map((v) => clinical ? { ...v, transcript: "" } : { id: v.id, appointmentId: v.appointmentId, status: v.status, signedAt: v.signedAt, items: v.items, createdAt: v.createdAt });
}

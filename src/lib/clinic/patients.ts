// Patients. Opening a record is logged by patient code (never the name).
import { store } from "../store";
import { HttpError } from "../auth/errors";
import { normalizePhone } from "../phone";
import { audit, loginActor, type Actor } from "../tenants";
import type { ClinicContext } from "../auth/clinic-scope";
import { requireAbility } from "./access";
import type { Gender, Patient, AppointmentSource } from "./types";
import { istDate } from "./time";

const bad = (m: string): never => { throw new HttpError(422, m); };
const clean = (v: unknown, n: number) => String(v ?? "").replace(/<[^>]*>/g, "").replace(/[ \t]+/g, " ").trim().slice(0, n);
const GENDERS: Gender[] = ["", "female", "male", "other"];

export interface PatientInput { name?: unknown; phone?: unknown; gender?: unknown; age?: unknown; birthYear?: unknown; medicalAlerts?: unknown }

export function patientFields(input: PatientInput, now = new Date()) {
  const name = clean(input.name, 80);
  if (!name) bad("Enter the patient's name.");
  const rawPhone = clean(input.phone, 20);
  const phone = rawPhone ? normalizePhone(rawPhone) : "";
  if (phone === null) bad("Enter a 10-digit Indian mobile number, or leave it empty.");
  const gender = String(input.gender ?? "") as Gender;
  if (!GENDERS.includes(gender)) bad("Choose a gender.");
  let birthYear: number | null = null;
  const year = Number(istDate(now).slice(0, 4));
  if (input.birthYear !== undefined && input.birthYear !== "" && input.birthYear !== null) birthYear = Number(input.birthYear);
  else if (input.age !== undefined && input.age !== "" && input.age !== null) birthYear = year - Number(input.age);
  if (birthYear !== null && (!Number.isInteger(birthYear) || birthYear < year - 120 || birthYear > year)) bad("Enter an age between 0 and 120.");
  return { name, phone: phone as string, gender, birthYear, medicalAlerts: clean(input.medicalAlerts, 500) };
}

export async function createPatient(ctx: ClinicContext, input: PatientInput, source: AppointmentSource = "desk", actor: Actor = loginActor(ctx.login)) {
  requireAbility(ctx, "patients");
  const f = patientFields(input);
  const p = await store.clinic.addPatient({ tenantId: ctx.tenant.id, ...f, source });
  await audit(ctx.tenant.id, actor, `Added patient ${p.code}`);
  return p;
}

/** Loads a patient of this clinic and logs that it was opened. */
export async function openPatient(ctx: ClinicContext, id: string) {
  requireAbility(ctx, "patients");
  const p = await store.clinic.getPatient(id);
  if (!p || p.tenantId !== ctx.tenant.id) throw new HttpError(404, "Not found.");
  await audit(ctx.tenant.id, loginActor(ctx.login), `Opened patient record ${p.code}`);
  return p;
}

/** For lists and the calendar: only this clinic's patients, not logged per row. */
export async function patientsByIds(ctx: ClinicContext, ids: string[]) {
  const out = new Map<string, Patient>();
  for (const id of Array.from(new Set(ids))) {
    const p = await store.clinic.getPatient(id);
    if (p && p.tenantId === ctx.tenant.id) out.set(id, p);
  }
  return out;
}

export async function updatePatient(ctx: ClinicContext, id: string, input: PatientInput) {
  requireAbility(ctx, "patients");
  const p = await store.clinic.getPatient(id);
  if (!p || p.tenantId !== ctx.tenant.id) throw new HttpError(404, "Not found.");
  const r = await store.clinic.updatePatient(id, patientFields(input));
  await audit(ctx.tenant.id, loginActor(ctx.login), `Updated patient ${p.code}`);
  return r;
}

export async function searchPatients(ctx: ClinicContext, q: unknown) {
  requireAbility(ctx, "patients");
  return store.clinic.searchPatients(ctx.tenant.id, clean(q, 60));
}

export const ageOf = (p: Pick<Patient, "birthYear">, now = new Date()) => (p.birthYear ? Number(istDate(now).slice(0, 4)) - p.birthYear : null);
export const genderShort = (g: Gender) => (g === "female" ? "F" : g === "male" ? "M" : g === "other" ? "O" : "");

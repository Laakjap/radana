// Prescriptions: structured medicine lines on a visit, the doctor's own templates,
// an allergy warning, and the print / WhatsApp copy for the patient.
// - Saved inside the visit's notes (notes.rx), so it is signed and locked with them.
// - Doctors and the owner only; reception never sees it (same rule as visit notes).
// - Radana never suggests a medicine or dose: the doctor writes every line. The only
//   help is the clinic's own past medicine names and the doctor's own templates.
import { store } from "../store";
import { HttpError } from "../auth/errors";
import type { ClinicContext } from "../auth/clinic-scope";
import { requireAbility } from "./access";
import { istParts, niceDate } from "./time";
import type { Patient, RxLine, Visit } from "./types";

const bad = (m: string): never => { throw new HttpError(422, m); };
const clean = (v: unknown, n: number) => String(v ?? "").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim().slice(0, n);
export const MAX_RX_LINES = 15;

/** Cleans medicine lines from the browser. Blank lines are dropped. */
export function cleanRx(input: unknown): RxLine[] {
  if (input === undefined || input === null) return [];
  if (!Array.isArray(input)) bad("Prescription must be a list.");
  const lines = (input as Record<string, unknown>[]).map((l): RxLine => ({
    medicine: clean(l?.medicine, 80), dose: clean(l?.dose, 40), when: clean(l?.when, 40), days: clean(l?.days, 12), note: clean(l?.note, 80),
  })).filter((l) => l.medicine);
  if (lines.length > MAX_RX_LINES) bad(`At most ${MAX_RX_LINES} medicines on one prescription.`);
  return lines;
}

export { allergyWarnings } from "./rx-shared";

// ---- The doctor's templates and the clinic's medicine names ----

export interface RxTemplate { id: string; name: string; lines: RxLine[]; advice: string }
const tKey = (tenantId: string) => `rx_templates:${tenantId}`;
const mKey = (tenantId: string) => `rx_meds:${tenantId}`;
const dKey = (tenantId: string) => `rx_doctors:${tenantId}`;

export async function listTemplates(ctx: ClinicContext): Promise<RxTemplate[]> {
  requireAbility(ctx, "clinical");
  return (await store.getState<RxTemplate[]>(tKey(ctx.tenant.id))) ?? [];
}
export async function saveTemplate(ctx: ClinicContext, input: { name?: unknown; lines?: unknown; advice?: unknown }) {
  requireAbility(ctx, "clinical");
  const name = clean(input.name, 40);
  if (!name) bad("Give the template a name, like \"After extraction\".");
  const lines = cleanRx(input.lines);
  if (!lines.length) bad("Add at least one medicine before saving a template.");
  const list = (await store.getState<RxTemplate[]>(tKey(ctx.tenant.id))) ?? [];
  const existing = list.find((t) => t.name.toLowerCase() === name.toLowerCase());
  const t: RxTemplate = { id: existing?.id ?? `rxt_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, name, lines, advice: clean(input.advice, 600) };
  const next = [t, ...list.filter((x) => x.id !== t.id)].slice(0, 40);
  await store.setState(tKey(ctx.tenant.id), next);
  return next;
}
export async function deleteTemplate(ctx: ClinicContext, id: string) {
  requireAbility(ctx, "clinical");
  const list = (await store.getState<RxTemplate[]>(tKey(ctx.tenant.id))) ?? [];
  const next = list.filter((t) => t.id !== id);
  await store.setState(tKey(ctx.tenant.id), next);
  return next;
}
export async function medicineNames(ctx: ClinicContext): Promise<string[]> {
  requireAbility(ctx, "clinical");
  return (await store.getState<string[]>(mKey(ctx.tenant.id))) ?? [];
}
/** Remembers medicine names this clinic has prescribed, for typing help next time. */
export async function rememberMedicines(tenantId: string, lines: RxLine[]) {
  if (!lines.length) return;
  const list = (await store.getState<string[]>(mKey(tenantId))) ?? [];
  const next = Array.from(new Set([...lines.map((l) => l.medicine), ...list])).slice(0, 300);
  await store.setState(mKey(tenantId), next);
}

// ---- The doctor's details printed on the prescription ----

export interface RxDoctor { name: string; qualifications: string; regNo: string }
export async function getDoctorDetails(tenantId: string, loginId: string): Promise<RxDoctor | null> {
  const all = (await store.getState<Record<string, RxDoctor>>(dKey(tenantId))) ?? {};
  return all[loginId] ?? null;
}
export async function saveDoctorDetails(ctx: ClinicContext, input: { name?: unknown; qualifications?: unknown; regNo?: unknown }) {
  requireAbility(ctx, "clinical");
  const d: RxDoctor = { name: clean(input.name, 60), qualifications: clean(input.qualifications, 80), regNo: clean(input.regNo, 40) };
  if (!d.name) bad("Add your name as it should appear on prescriptions.");
  const all = (await store.getState<Record<string, RxDoctor>>(dKey(ctx.tenant.id))) ?? {};
  all[ctx.login.id] = d;
  await store.setState(dKey(ctx.tenant.id), all);
  return d;
}

// ---- The patient's copy ----

export function ageOf(p: Patient, now = new Date()) {
  return p.birthYear ? Number(istParts(now.toISOString()).date.slice(0, 4)) - p.birthYear : null;
}

/** Plain text for WhatsApp, sent from the clinic's own phone. */
export function rxText(clinicName: string, v: Visit, p: Patient, d: RxDoctor | null) {
  const lines = v.notes.rx ?? [];
  const date = niceDate(istParts(v.signedAt ?? v.updatedAt).date);
  const head = `*${clinicName}*\nPrescription · ${date}\n${p.name}${ageOf(p) ? `, ${ageOf(p)}` : ""} · ${p.code}`;
  const doc = d ? `\n${d.name}${d.qualifications ? `, ${d.qualifications}` : ""}${d.regNo ? ` · Reg. ${d.regNo}` : ""}` : "";
  const body = lines.map((l, i) => `${i + 1}. ${l.medicine}${l.dose ? ` ${l.dose}` : ""}${l.when ? ` · ${l.when}` : ""}${l.days ? ` · ${l.days} days` : ""}${l.note ? ` · ${l.note}` : ""}`).join("\n");
  const advice = v.notes.advice?.trim() ? `\n\nAdvice: ${v.notes.advice.trim()}` : "";
  return `${head}${doc}\n\nRx\n${body}${advice}`;
}

export function rxWhatsAppLink(phone: string, text: string) {
  const digits = phone.replace(/\D/g, "").slice(-10);
  if (digits.length !== 10) return null;
  return `https://wa.me/91${digits}?text=${encodeURIComponent(text)}`;
}

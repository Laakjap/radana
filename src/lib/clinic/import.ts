// Patient import from a spreadsheet (CSV, saved from Excel or Google Sheets).
// Owner only. The browser reads the file and sends rows in batches; each batch is
// checked with the same rules as adding a patient by hand. A dry run reports what
// would happen without saving anything. Patients already in the clinic (same phone
// and name) and repeats within the file are skipped, never doubled.
import { store } from "../store";
import { HttpError } from "../auth/errors";
import { audit, loginActor } from "../tenants";
import type { ClinicContext } from "../auth/clinic-scope";
import { requireAbility } from "./access";
import { patientFields } from "./patients";
import type { Gender } from "./types";

export const IMPORT_BATCH = 200;
export const IMPORT_MAX_ROWS = 5000;

export interface ImportRow { name?: unknown; phone?: unknown; gender?: unknown; age?: unknown; dob?: unknown; alerts?: unknown }
export interface ImportResult { added: number; skipped: number; errors: { row: number; message: string }[] }

/** "M", "Male", "F", "female", "Other" → Radana's gender; anything else is left blank. */
export function parseGender(v: unknown): Gender {
  const s = String(v ?? "").trim().toLowerCase();
  if (["m", "male", "man", "boy", "पुरुष"].includes(s)) return "male";
  if (["f", "female", "woman", "girl", "महिला"].includes(s)) return "female";
  if (["o", "other", "others", "transgender"].includes(s)) return "other";
  return "";
}

/** A birth year from 1990-05-12, 12/05/1990, 12-05-1990 or a plain year. Null if none. */
export function parseBirthYear(v: unknown): number | null {
  const s = String(v ?? "").trim();
  if (!s) return null;
  const m = s.match(/^(\d{4})[-/.]\d{1,2}[-/.]\d{1,2}$/) ?? s.match(/^\d{1,2}[-/.]\d{1,2}[-/.](\d{4})$/) ?? s.match(/^(\d{4})$/);
  return m ? Number(m[1]) : null;
}

const key = (name: string, phone: string) => `${name.trim().toLowerCase().replace(/\s+/g, " ")}|${phone}`;

export async function importPatients(ctx: ClinicContext, rowsIn: unknown, opts: { dryRun: boolean; firstRow?: number }, now = new Date()): Promise<ImportResult> {
  requireAbility(ctx, "settings");
  if (!Array.isArray(rowsIn)) throw new HttpError(422, "No rows to import.");
  if (rowsIn.length > IMPORT_BATCH) throw new HttpError(422, `Send at most ${IMPORT_BATCH} rows at a time.`);
  const first = Number(opts.firstRow) || 2; // row 1 is the header
  const seen = new Set<string>(); // repeats within this batch
  // Already in the clinic: same name and phone (looked up by phone, or by name when there's no phone).
  const already = async (name: string, phone: string) => {
    const list = phone ? await store.clinic.findPatientsByPhone(ctx.tenant.id, phone) : await store.clinic.searchPatients(ctx.tenant.id, name);
    return list.some((p) => key(p.name, p.phone) === key(name, phone));
  };
  const out: ImportResult = { added: 0, skipped: 0, errors: [] };
  for (let i = 0; i < rowsIn.length; i++) {
    const r = (rowsIn[i] ?? {}) as ImportRow;
    const rowNo = first + i;
    if (!String(r.name ?? "").trim() && !String(r.phone ?? "").trim()) { out.skipped++; continue; } // blank line
    try {
      const age = String(r.age ?? "").trim();
      const f = patientFields({
        name: r.name, phone: r.phone, gender: parseGender(r.gender), medicalAlerts: r.alerts,
        ...(parseBirthYear(r.dob) !== null ? { birthYear: parseBirthYear(r.dob) } : age ? { age: Number(age.replace(/[^\d]/g, "")) } : {}),
      }, now);
      const k = key(f.name, f.phone);
      if (seen.has(k) || (await already(f.name, f.phone))) { out.skipped++; continue; }
      seen.add(k);
      if (!opts.dryRun) await store.clinic.addPatient({ tenantId: ctx.tenant.id, ...f, source: "desk" });
      out.added++;
    } catch (e) {
      out.errors.push({ row: rowNo, message: e instanceof HttpError ? e.message : "Couldn't read this row." });
    }
  }
  if (!opts.dryRun && out.added) await audit(ctx.tenant.id, loginActor(ctx.login), `Imported ${out.added} patients from a file`);
  return out;
}

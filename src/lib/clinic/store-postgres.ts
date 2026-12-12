// Radana Clinic tables on Supabase Postgres (Mumbai). Same behaviour as the memory store.
import type postgres from "postgres";
import type { ClinicStore, Chair, PriceItem, Patient, Appointment } from "./types";

type Sql = ReturnType<typeof postgres>;
type Row = Record<string, unknown>;
const iso = (v: unknown): string | null => (v == null ? null : new Date(v as string).toISOString());
const str = (v: unknown) => (typeof v === "string" ? v : "");
const words = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

const toChair = (r: Row): Chair => ({ id: str(r.id), tenantId: str(r.clinic_id), name: str(r.name), position: Number(r.position), active: r.active === true });
const toPrice = (r: Row): PriceItem => ({
  id: str(r.id), tenantId: str(r.clinic_id), name: str(r.name), category: str(r.category), pricePaise: Number(r.price_paise),
  taxPct: Number(r.tax_pct), active: r.active === true,
});
const toPatient = (r: Row): Patient => ({
  id: str(r.id), tenantId: str(r.clinic_id), code: str(r.code), name: str(r.name), phone: str(r.phone), gender: str(r.gender) as Patient["gender"],
  birthYear: r.birth_year == null ? null : Number(r.birth_year), medicalAlerts: str(r.medical_alerts), createdAt: iso(r.created_at) ?? "",
  source: str(r.source) as Patient["source"],
});
const toAppt = (r: Row): Appointment => ({
  id: str(r.id), tenantId: str(r.clinic_id), patientId: str(r.patient_id), chairId: (r.chair_id as string) ?? null,
  doctorLoginId: (r.doctor_login_id as string) ?? null, start: iso(r.start_at) ?? "", minutes: Number(r.minutes), reason: str(r.reason),
  status: str(r.status) as Appointment["status"], source: str(r.source) as Appointment["source"],
  bookingRequestId: (r.booking_request_id as string) ?? null, checkedInAt: iso(r.checked_in_at), createdAt: iso(r.created_at) ?? "",
});

const CHAIR: Record<string, string> = { name: "name", position: "position", active: "active" };
const PRICE: Record<string, string> = { name: "name", category: "category", pricePaise: "price_paise", taxPct: "tax_pct", active: "active" };
const PATIENT: Record<string, string> = { name: "name", phone: "phone", gender: "gender", birthYear: "birth_year", medicalAlerts: "medical_alerts" };
const APPT: Record<string, string> = {
  chairId: "chair_id", doctorLoginId: "doctor_login_id", start: "start_at", minutes: "minutes", reason: "reason", status: "status",
  source: "source", bookingRequestId: "booking_request_id", checkedInAt: "checked_in_at",
};
function cols(p: Record<string, unknown>, map: Record<string, string>) {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(p)) if (map[k] && v !== undefined) out[map[k]] = v;
  return out;
}

export function postgresClinicStore(sql: Sql): ClinicStore {
  async function upd<T>(table: string, id: string, values: Record<string, unknown>, map: (r: Row) => T): Promise<T> {
    const rows = Object.keys(values).length
      ? await sql`update ${sql("radana." + table)} set ${sql(values)} where id = ${id} returning *`
      : await sql`select * from ${sql("radana." + table)} where id = ${id}`;
    if (!rows.length) throw new Error("NOT_FOUND");
    return map(rows[0]);
  }
  return {
    async listChairs(tenantId) { return (await sql`select * from radana.chairs where clinic_id = ${tenantId} order by position, id`).map(toChair); },
    async addChair(c) {
      const [r] = await sql`insert into radana.chairs ${sql({ clinic_id: c.tenantId, name: c.name, position: c.position, active: c.active })} returning *`;
      return toChair(r);
    },
    async updateChair(id, p) { return upd("chairs", id, cols(p, CHAIR), toChair); },

    async listPriceItems(tenantId) {
      return (await sql`select * from radana.price_items where clinic_id = ${tenantId} order by category, name, id`).map(toPrice);
    },
    async addPriceItem(p) {
      const [r] = await sql`insert into radana.price_items ${sql({ clinic_id: p.tenantId, name: p.name, category: p.category, price_paise: p.pricePaise, tax_pct: p.taxPct, active: p.active })} returning *`;
      return toPrice(r);
    },
    async updatePriceItem(id, p) { return upd("price_items", id, cols(p, PRICE), toPrice); },

    async addPatient(p) {
      return sql.begin(async (tx) => {
        // One counter row per clinic, locked for the insert, so codes never repeat.
        const [seq] = await tx`insert into radana.clinic_counters (clinic_id, name, value) values (${p.tenantId}, 'patient', 1)
          on conflict (clinic_id, name) do update set value = radana.clinic_counters.value + 1 returning value`;
        const code = `P-${String(seq.value).padStart(4, "0")}`;
        const [r] = await tx`insert into radana.patients ${tx({
          clinic_id: p.tenantId, code, name: p.name, phone: p.phone, gender: p.gender, birth_year: p.birthYear, medical_alerts: p.medicalAlerts, source: p.source,
        })} returning *`;
        return toPatient(r);
      });
    },
    async getPatient(id) { const [r] = await sql`select * from radana.patients where id = ${id}`; return r ? toPatient(r) : null; },
    async updatePatient(id, p) { return upd("patients", id, cols(p, PATIENT), toPatient); },
    async searchPatients(tenantId, q) {
      const s = q.trim();
      const digits = s.replace(/\D/g, "");
      let where = sql`true`;
      if (/^P-?\d+$/i.test(s)) where = sql`code = ${"P-" + digits.padStart(4, "0")}`;
      else if (digits.length >= 4 && digits.length === s.replace(/[\s+-]/g, "").length) where = sql`phone like ${"%" + digits + "%"}`;
      else if (s) where = words(s).reduce((acc, w) => sql`${acc} and name ~* ${"\\m" + w.replace(/[^a-z0-9]/g, "")}`, sql`true`);
      return (await sql`select * from radana.patients where clinic_id = ${tenantId} and ${where} order by created_at desc, id desc limit 50`).map(toPatient);
    },
    async findPatientsByPhone(tenantId, phone) {
      if (!phone) return [];
      return (await sql`select * from radana.patients where clinic_id = ${tenantId} and phone = ${phone} order by created_at`).map(toPatient);
    },

    async addAppointment(a) {
      const [r] = await sql`insert into radana.appointments ${sql({
        clinic_id: a.tenantId, patient_id: a.patientId, chair_id: a.chairId, doctor_login_id: a.doctorLoginId, start_at: a.start, minutes: a.minutes,
        reason: a.reason, status: a.status, source: a.source, booking_request_id: a.bookingRequestId, checked_in_at: a.checkedInAt,
      })} returning *`;
      return toAppt(r);
    },
    async getAppointment(id) { const [r] = await sql`select * from radana.appointments where id = ${id}`; return r ? toAppt(r) : null; },
    async updateAppointment(id, p) { return upd("appointments", id, cols(p, APPT), toAppt); },
    async listAppointments(tenantId, fromIso, toIso) {
      return (await sql`select * from radana.appointments where clinic_id = ${tenantId} and start_at >= ${fromIso} and start_at < ${toIso} order by start_at, id`).map(toAppt);
    },
    async listPatientAppointments(patientId) {
      return (await sql`select * from radana.appointments where patient_id = ${patientId} order by start_at desc, id desc`).map(toAppt);
    },
  };
}

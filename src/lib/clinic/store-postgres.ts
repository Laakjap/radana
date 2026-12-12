// Radana Clinic tables on Supabase Postgres (Mumbai). Same behaviour as the memory store.
import type postgres from "postgres";
import type { ClinicStore, Chair, PriceItem, Patient, Appointment, Visit, VisitNotes, Invoice, Payment, CustomSite, CustomVersion } from "./types";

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

const toVisit = (r: Row): Visit => ({
  id: str(r.id), tenantId: str(r.clinic_id), appointmentId: str(r.appointment_id), patientId: str(r.patient_id),
  doctorLoginId: (r.doctor_login_id as string) ?? null, createdAt: iso(r.created_at) ?? "", updatedAt: iso(r.updated_at) ?? "",
  status: str(r.status) as Visit["status"], signedAt: iso(r.signed_at), notes: (r.notes as VisitNotes) ?? ({} as VisitNotes),
  teeth: (r.teeth as Visit["teeth"]) ?? [], items: (r.items as Visit["items"]) ?? [], plan: str(r.plan),
  nextVisit: (r.next_visit as Visit["nextVisit"]) ?? null, deskNote: str(r.desk_note), transcript: str(r.transcript),
  aiUsed: r.ai_used === true, sentAt: iso(r.sent_at), deskDoneAt: iso(r.desk_done_at),
});

const toInvoice = (r: Row): Invoice => ({
  id: str(r.id), tenantId: str(r.clinic_id), number: str(r.number), patientId: str(r.patient_id), visitId: (r.visit_id as string) ?? null,
  createdAt: iso(r.created_at) ?? "", createdBy: str(r.created_by), lines: (r.lines as Invoice["lines"]) ?? [],
  subtotalPaise: Number(r.subtotal_paise), discountPaise: Number(r.discount_paise), taxPaise: Number(r.tax_paise), totalPaise: Number(r.total_paise),
  paidPaise: Number(r.paid_paise), status: str(r.status) as Invoice["status"], voidReason: str(r.void_reason), receiptHash: str(r.receipt_hash),
});
const toPayment = (r: Row): Payment => ({
  id: str(r.id), tenantId: str(r.clinic_id), invoiceId: str(r.invoice_id), at: iso(r.at) ?? "", amountPaise: Number(r.amount_paise),
  method: str(r.method) as Payment["method"], reference: str(r.reference), takenBy: str(r.taken_by),
});

const toCustom = (r: Row): CustomSite => ({
  id: str(r.id), tenantId: str(r.clinic_id), createdAt: iso(r.created_at) ?? "", updatedAt: iso(r.updated_at) ?? "", brief: str(r.brief),
  status: str(r.status) as CustomSite["status"], roundsIncluded: Number(r.rounds_included), roundsUsed: Number(r.rounds_used), extraRounds: Number(r.extra_rounds),
  reviewHash: (r.review_hash as string) ?? null, messages: (r.messages as CustomSite["messages"]) ?? [], publishedVersion: r.published_version == null ? null : Number(r.published_version),
  publishedHtml: (r.published_html as string) ?? null, publishedAt: iso(r.published_at),
});
const toCustomVersion = (r: Row): CustomVersion => ({ id: str(r.id), projectId: str(r.project_id), n: Number(r.n), html: str(r.html), note: str(r.note), createdAt: iso(r.created_at) ?? "" });
const CUSTOM: Record<string, string> = {
  brief: "brief", status: "status", roundsIncluded: "rounds_included", roundsUsed: "rounds_used", extraRounds: "extra_rounds", reviewHash: "review_hash",
  messages: "messages", publishedVersion: "published_version", publishedHtml: "published_html", publishedAt: "published_at",
};

const CHAIR: Record<string, string> = { name: "name", position: "position", active: "active" };
const PRICE: Record<string, string> = { name: "name", category: "category", pricePaise: "price_paise", taxPct: "tax_pct", active: "active" };
const PATIENT: Record<string, string> = { name: "name", phone: "phone", gender: "gender", birthYear: "birth_year", medicalAlerts: "medical_alerts" };
const APPT: Record<string, string> = {
  chairId: "chair_id", doctorLoginId: "doctor_login_id", start: "start_at", minutes: "minutes", reason: "reason", status: "status",
  source: "source", bookingRequestId: "booking_request_id", checkedInAt: "checked_in_at",
};
const VISIT: Record<string, string> = {
  doctorLoginId: "doctor_login_id", status: "status", signedAt: "signed_at", notes: "notes", teeth: "teeth", items: "items", plan: "plan",
  nextVisit: "next_visit", deskNote: "desk_note", transcript: "transcript", aiUsed: "ai_used", sentAt: "sent_at", deskDoneAt: "desk_done_at",
};
const JSON_COLS = new Set(["notes", "teeth", "items", "next_visit"]);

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
  const vcols = (p: Record<string, unknown>) => {
    const c = cols(p, VISIT);
    for (const k of Object.keys(c)) if (JSON_COLS.has(k) && c[k] !== null) c[k] = sql.json(c[k] as Parameters<typeof sql.json>[0]);
    return c;
  };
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
    async countNewPatients(tenantId, fromIso, toIso) {
      const [r] = await sql`select count(*)::int as n from radana.patients where clinic_id = ${tenantId} and created_at >= ${fromIso} and created_at < ${toIso}`;
      return Number(r.n);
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

    async addVisit(v) {
      const [r] = await sql`insert into radana.visits ${sql({ clinic_id: v.tenantId, appointment_id: v.appointmentId, patient_id: v.patientId, ...vcols(v as unknown as Record<string, unknown>) })} returning *`;
      return toVisit(r);
    },
    async getVisit(id) { const [r] = await sql`select * from radana.visits where id = ${id}`; return r ? toVisit(r) : null; },
    async getVisitByAppointment(appointmentId) { const [r] = await sql`select * from radana.visits where appointment_id = ${appointmentId}`; return r ? toVisit(r) : null; },
    async updateVisit(id, p) { return upd("visits", id, vcols(p as Record<string, unknown>), toVisit); },
    async listPatientVisits(patientId) {
      return (await sql`select * from radana.visits where patient_id = ${patientId} order by created_at desc, id desc`).map(toVisit);
    },
    async listSentVisits(tenantId, fromIso, toIso) {
      return (await sql`select * from radana.visits where clinic_id = ${tenantId} and sent_at >= ${fromIso} and sent_at < ${toIso} order by sent_at desc`).map(toVisit);
    },

    async addInvoice(i) {
      return sql.begin(async (tx) => {
        const [seq] = await tx`insert into radana.clinic_counters (clinic_id, name, value) values (${i.tenantId}, 'receipt', 1)
          on conflict (clinic_id, name) do update set value = radana.clinic_counters.value + 1 returning value`;
        const [r] = await tx`insert into radana.invoices ${tx({
          clinic_id: i.tenantId, number: `R-${String(seq.value).padStart(4, "0")}`, patient_id: i.patientId, visit_id: i.visitId, created_by: i.createdBy,
          lines: tx.json(i.lines as unknown as Parameters<typeof tx.json>[0]), subtotal_paise: i.subtotalPaise, discount_paise: i.discountPaise, tax_paise: i.taxPaise,
          total_paise: i.totalPaise, paid_paise: i.paidPaise, status: i.status, void_reason: i.voidReason, receipt_hash: i.receiptHash,
        })} returning *`;
        return toInvoice(r);
      });
    },
    async getInvoice(id) { const [r] = await sql`select * from radana.invoices where id = ${id}`; return r ? toInvoice(r) : null; },
    async getInvoiceByVisit(visitId) { const [r] = await sql`select * from radana.invoices where visit_id = ${visitId}`; return r ? toInvoice(r) : null; },
    async getInvoiceByReceiptHash(hash) { const [r] = await sql`select * from radana.invoices where receipt_hash = ${hash}`; return r ? toInvoice(r) : null; },
    async updateInvoice(id, p) { return upd("invoices", id, cols(p, { status: "status", voidReason: "void_reason", receiptHash: "receipt_hash" }), toInvoice); },
    async listInvoices(tenantId, fromIso, toIso) {
      return (await sql`select * from radana.invoices where clinic_id = ${tenantId} and created_at >= ${fromIso} and created_at < ${toIso} order by created_at desc, id desc`).map(toInvoice);
    },
    async listOpenInvoices(tenantId) { return (await sql`select * from radana.invoices where clinic_id = ${tenantId} and status = 'open' order by created_at desc`).map(toInvoice); },
    async listPatientInvoices(patientId) { return (await sql`select * from radana.invoices where patient_id = ${patientId} order by created_at desc`).map(toInvoice); },
    async addPayment(p) {
      return sql.begin(async (tx) => {
        // Lock the bill, check what's due, record the payment and the new paid amount together.
        const [inv] = await tx`select * from radana.invoices where id = ${p.invoiceId} for update`;
        if (!inv) throw new Error("NOT_FOUND");
        const paid = Number(inv.paid_paise), total = Number(inv.total_paise);
        if (inv.status !== "open" || paid + p.amountPaise > total) throw new Error("OVERPAY");
        const [pay] = await tx`insert into radana.payments ${tx({ clinic_id: p.tenantId, invoice_id: p.invoiceId, amount_paise: p.amountPaise, method: p.method, reference: p.reference, taken_by: p.takenBy })} returning *`;
        const [r] = await tx`update radana.invoices set paid_paise = ${paid + p.amountPaise}, status = ${paid + p.amountPaise === total ? "paid" : "open"} where id = ${p.invoiceId} returning *`;
        return { payment: toPayment(pay), invoice: toInvoice(r) };
      });
    },
    async listPayments(invoiceId) { return (await sql`select * from radana.payments where invoice_id = ${invoiceId} order by at, id`).map(toPayment); },
    async listPaymentsBetween(tenantId, fromIso, toIso) {
      return (await sql`select * from radana.payments where clinic_id = ${tenantId} and at >= ${fromIso} and at < ${toIso} order by at`).map(toPayment);
    },

    async getCustomSite(tenantId) { const [r] = await sql`select * from radana.custom_sites where clinic_id = ${tenantId}`; return r ? toCustom(r) : null; },
    async getCustomSiteByReviewHash(hash) { if (!hash) return null; const [r] = await sql`select * from radana.custom_sites where review_hash = ${hash}`; return r ? toCustom(r) : null; },
    async createCustomSite(c) { const [r] = await sql`insert into radana.custom_sites ${sql({ clinic_id: c.tenantId, brief: c.brief })} returning *`; return toCustom(r); },
    async updateCustomSite(id, p) {
      const c = cols(p as Record<string, unknown>, CUSTOM);
      if (c.messages !== undefined) c.messages = sql.json(c.messages as Parameters<typeof sql.json>[0]);
      return upd("custom_sites", id, c, toCustom);
    },
    async addCustomVersion(v) {
      const [r] = await sql`insert into radana.custom_site_versions ${sql({ project_id: v.projectId, n: v.n, html: v.html, note: v.note })} returning *`;
      return toCustomVersion(r);
    },
    async listCustomVersions(projectId) { return (await sql`select * from radana.custom_site_versions where project_id = ${projectId} order by n`).map(toCustomVersion); },
    async listCustomSites() { return (await sql`select * from radana.custom_sites order by updated_at desc`).map(toCustom); },

    async bumpCounter(tenantId, name) {
      const [r] = await sql`insert into radana.clinic_counters (clinic_id, name, value) values (${tenantId}, ${name}, 1)
        on conflict (clinic_id, name) do update set value = radana.clinic_counters.value + 1 returning value`;
      return Number(r.value);
    },
    async getCounter(tenantId, name) {
      const [r] = await sql`select value from radana.clinic_counters where clinic_id = ${tenantId} and name = ${name}`;
      return r ? Number(r.value) : 0;
    },
  };
}

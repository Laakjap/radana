// In-memory Radana Clinic store: same rules as the Postgres tables (patient codes
// per clinic, phone format), so tests behave like production.
import type { ClinicStore, Chair, PriceItem, Patient, Appointment, Visit, Invoice, Payment, CustomSite, CustomVersion } from "./types";

export interface ClinicDB {
  chairs: Chair[];
  prices: PriceItem[];
  patients: Patient[];
  appointments: Appointment[];
  visits: Visit[];
  invoices: Invoice[];
  payments: Payment[];
  customSites: CustomSite[];
  customVersions: CustomVersion[];
  patientSeq: Record<string, number>;
  counters: Record<string, number>;
}

export const emptyClinicDB = (): ClinicDB => ({ chairs: [], prices: [], patients: [], appointments: [], visits: [], invoices: [], payments: [], customSites: [], customVersions: [], patientSeq: {}, counters: {} });

const clone = <T>(x: T): T => structuredClone(x);
const words = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

export function memoryClinicStore(getDb: () => ClinicDB, save: () => void, nextId: (key: string) => string): ClinicStore {
  const db = () => { const d = getDb(); d.visits ??= []; d.counters ??= {}; d.invoices ??= []; d.payments ??= []; d.customSites ??= []; d.customVersions ??= []; return d; };
  function patch<T extends { id: string }>(list: T[], id: string, p: object): T {
    const i = list.findIndex((x) => x.id === id);
    if (i < 0) throw new Error("NOT_FOUND");
    list[i] = { ...list[i], ...(Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined)) as Partial<T>) };
    save();
    return clone(list[i]);
  }
  return {
    async listChairs(tenantId) { return clone(db().chairs.filter((c) => c.tenantId === tenantId).sort((a, b) => a.position - b.position)); },
    async addChair(c) { const r = { ...c, id: nextId("CHR") }; db().chairs.push(r); save(); return clone(r); },
    async updateChair(id, p) { return patch(db().chairs, id, p); },

    async listPriceItems(tenantId) {
      return clone(db().prices.filter((p) => p.tenantId === tenantId).sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name)));
    },
    async addPriceItem(p) { const r = { ...p, id: nextId("PRC") }; db().prices.push(r); save(); return clone(r); },
    async updatePriceItem(id, p) { return patch(db().prices, id, p); },

    async addPatient(p) {
      if (p.phone && !/^\+91[6-9]\d{9}$/.test(p.phone)) throw new Error("bad phone");
      const n = (db().patientSeq[p.tenantId] = (db().patientSeq[p.tenantId] || 0) + 1);
      const r: Patient = { ...p, id: nextId("PAT"), code: `P-${String(n).padStart(4, "0")}`, createdAt: new Date().toISOString() };
      db().patients.push(r);
      save();
      return clone(r);
    },
    async getPatient(id) { const p = db().patients.find((x) => x.id === id); return p ? clone(p) : null; },
    async updatePatient(id, p) { return patch(db().patients, id, p); },
    async searchPatients(tenantId, q) {
      const mine = db().patients.filter((p) => p.tenantId === tenantId);
      const s = q.trim();
      let hits = mine;
      if (s) {
        const digits = s.replace(/\D/g, "");
        const code = s.toUpperCase();
        const qw = words(s);
        hits = mine.filter((p) => {
          if (/^P-?\d+$/i.test(s)) return p.code === `P-${code.replace(/\D/g, "").padStart(4, "0")}`;
          if (digits.length >= 4 && digits.length === s.replace(/[\s+-]/g, "").length) return p.phone.replace(/\D/g, "").includes(digits);
          const w = words(p.name);
          return qw.every((x) => w.some((y) => y.startsWith(x)));
        });
      }
      return clone([...hits].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id)).slice(0, 50));
    },
    async countNewPatients(tenantId, fromIso, toIso) {
      const from = Date.parse(fromIso), to = Date.parse(toIso);
      return db().patients.filter((p) => p.tenantId === tenantId && Date.parse(p.createdAt) >= from && Date.parse(p.createdAt) < to).length;
    },
    async findPatientsByPhone(tenantId, phone) { return clone(db().patients.filter((p) => p.tenantId === tenantId && phone && p.phone === phone)); },

    async addAppointment(a) {
      const r: Appointment = { ...a, id: nextId("APT"), createdAt: new Date().toISOString() };
      db().appointments.push(r);
      save();
      return clone(r);
    },
    async getAppointment(id) { const a = db().appointments.find((x) => x.id === id); return a ? clone(a) : null; },
    async updateAppointment(id, p) { return patch(db().appointments, id, p); },
    async listAppointments(tenantId, fromIso, toIso) {
      const from = Date.parse(fromIso), to = Date.parse(toIso);
      return clone(db().appointments
        .filter((a) => a.tenantId === tenantId && Date.parse(a.start) >= from && Date.parse(a.start) < to)
        .sort((a, b) => Date.parse(a.start) - Date.parse(b.start) || a.id.localeCompare(b.id)));
    },
    async listPatientAppointments(patientId) {
      return clone(db().appointments.filter((a) => a.patientId === patientId).sort((a, b) => Date.parse(b.start) - Date.parse(a.start)));
    },

    async addVisit(v) {
      if (db().visits.some((x) => x.appointmentId === v.appointmentId)) throw new Error("duplicate visit");
      const t = new Date().toISOString();
      const r: Visit = { ...clone(v), id: nextId("VST"), createdAt: t, updatedAt: t };
      db().visits.push(r);
      save();
      return clone(r);
    },
    async getVisit(id) { const v = db().visits.find((x) => x.id === id); return v ? clone(v) : null; },
    async getVisitByAppointment(appointmentId) { const v = db().visits.find((x) => x.appointmentId === appointmentId); return v ? clone(v) : null; },
    async updateVisit(id, p) {
      const cur = db().visits.find((x) => x.id === id);
      if (cur?.status === "signed") {
        const locked = ["notes", "teeth", "items", "plan", "status"] as const;
        for (const k of locked) if (k in p && (p as Record<string, unknown>)[k] !== undefined && JSON.stringify((p as Record<string, unknown>)[k]) !== JSON.stringify(cur[k])) throw new Error("Signed visit notes can't be changed.");
      }
      return patch(db().visits, id, { ...clone(p), updatedAt: new Date().toISOString() });
    },
    async listPatientVisits(patientId) {
      return clone(db().visits.filter((v) => v.patientId === patientId).sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id)));
    },
    async listSentVisits(tenantId, fromIso, toIso) {
      const from = Date.parse(fromIso), to = Date.parse(toIso);
      return clone(db().visits.filter((v) => v.tenantId === tenantId && v.sentAt && Date.parse(v.sentAt) >= from && Date.parse(v.sentAt) < to)
        .sort((a, b) => (b.sentAt ?? "").localeCompare(a.sentAt ?? "")));
    },

    async addInvoice(i) {
      if (i.visitId && db().invoices.some((x) => x.visitId === i.visitId)) throw new Error("duplicate invoice for visit");
      const k = `${i.tenantId}:receipt`;
      const n = (db().counters[k] = (db().counters[k] || 0) + 1);
      const r: Invoice = { ...clone(i), id: nextId("INV"), number: `R-${String(n).padStart(4, "0")}`, createdAt: new Date().toISOString() };
      db().invoices.push(r);
      save();
      return clone(r);
    },
    async getInvoice(id) { const x = db().invoices.find((v) => v.id === id); return x ? clone(x) : null; },
    async getInvoiceByVisit(visitId) { const x = db().invoices.find((v) => v.visitId === visitId); return x ? clone(x) : null; },
    async getInvoiceByReceiptHash(hash) { const x = db().invoices.find((v) => v.receiptHash === hash); return x ? clone(x) : null; },
    async updateInvoice(id, p) { return patch(db().invoices, id, p); },
    async listInvoices(tenantId, fromIso, toIso) {
      const from = Date.parse(fromIso), to = Date.parse(toIso);
      return clone(db().invoices.filter((v) => v.tenantId === tenantId && Date.parse(v.createdAt) >= from && Date.parse(v.createdAt) < to).sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id)));
    },
    async listOpenInvoices(tenantId) { return clone(db().invoices.filter((v) => v.tenantId === tenantId && v.status === "open").sort((a, b) => b.createdAt.localeCompare(a.createdAt))); },
    async listPatientInvoices(patientId) { return clone(db().invoices.filter((v) => v.patientId === patientId).sort((a, b) => b.createdAt.localeCompare(a.createdAt))); },
    async addPayment(p) {
      const inv = db().invoices.find((v) => v.id === p.invoiceId);
      if (!inv) throw new Error("NOT_FOUND");
      if (inv.status !== "open" || inv.paidPaise + p.amountPaise > inv.totalPaise) throw new Error("OVERPAY");
      const pay: Payment = { ...clone(p), id: nextId("PAY"), at: new Date().toISOString() };
      db().payments.push(pay);
      inv.paidPaise += p.amountPaise;
      if (inv.paidPaise === inv.totalPaise) inv.status = "paid";
      save();
      return { payment: clone(pay), invoice: clone(inv) };
    },
    async listPayments(invoiceId) { return clone(db().payments.filter((x) => x.invoiceId === invoiceId).sort((a, b) => a.at.localeCompare(b.at))); },
    async listPaymentsBetween(tenantId, fromIso, toIso) {
      const from = Date.parse(fromIso), to = Date.parse(toIso);
      return clone(db().payments.filter((x) => x.tenantId === tenantId && Date.parse(x.at) >= from && Date.parse(x.at) < to));
    },

    async getCustomSite(tenantId) { const c = db().customSites.find((x) => x.tenantId === tenantId); return c ? clone(c) : null; },
    async getCustomSiteByReviewHash(hash) { const c = db().customSites.find((x) => hash && x.reviewHash === hash); return c ? clone(c) : null; },
    async createCustomSite(c) {
      if (db().customSites.some((x) => x.tenantId === c.tenantId)) throw new Error("duplicate custom site");
      const t = new Date().toISOString();
      const r: CustomSite = { id: nextId("CST"), tenantId: c.tenantId, brief: c.brief, createdAt: t, updatedAt: t, status: "building", roundsIncluded: 3, roundsUsed: 0, extraRounds: 0, reviewHash: null, messages: [], publishedVersion: null, publishedHtml: null, publishedAt: null };
      db().customSites.push(r);
      save();
      return clone(r);
    },
    async updateCustomSite(id, p) { return patch(db().customSites, id, { ...clone(p), updatedAt: new Date().toISOString() }); },
    async addCustomVersion(v) {
      if (db().customVersions.some((x) => x.projectId === v.projectId && x.n === v.n)) throw new Error("duplicate version");
      const r: CustomVersion = { ...v, id: nextId("CSV"), createdAt: new Date().toISOString() };
      db().customVersions.push(r);
      save();
      return clone(r);
    },
    async listCustomVersions(projectId) { return clone(db().customVersions.filter((x) => x.projectId === projectId).sort((a, b) => a.n - b.n)); },
    async listCustomSites() { return clone([...db().customSites].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))); },

    async bumpCounter(tenantId, name) { const k = `${tenantId}:${name}`; db().counters[k] = (db().counters[k] || 0) + 1; save(); return db().counters[k]; },
    async getCounter(tenantId, name) { return db().counters[`${tenantId}:${name}`] || 0; },
  };
}

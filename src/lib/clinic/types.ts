// Radana Clinic: the day-to-day clinic software (reception, doctor, owner).
// Everything here belongs to one clinic (tenantId) and is reached only through
// withClinicRole(), which takes the clinic from the signed session (docs/CLINIC-V1-PLAN.md).
// Patient records are health data: every opening of one is written to the activity log
// (by patient code, never by name), and reception never sees clinical notes.

export interface Chair {
  id: string;
  tenantId: string;
  name: string; // "Chair 1", "Hygiene"
  position: number; // order on the calendar
  active: boolean;
}

export interface PriceItem {
  id: string;
  tenantId: string;
  name: string; // "RCT · molar"
  category: string; // "Endodontics"
  pricePaise: number; // whole paise, never floats
  taxPct: number; // 0 for most treatment (healthcare); 18 for cosmetic items, as the clinic sets
  active: boolean;
}

export type Gender = "female" | "male" | "other" | "";

export interface Patient {
  id: string;
  tenantId: string;
  code: string; // "P-0007", unique per clinic; what the activity log names
  name: string;
  phone: string; // +91XXXXXXXXXX, or "" when the patient gave none
  gender: Gender;
  birthYear: number | null;
  medicalAlerts: string; // allergies, conditions, medicines: shown to doctor and reception
  createdAt: string;
  source: AppointmentSource;
}

export type AppointmentStatus = "booked" | "checked_in" | "in_chair" | "done" | "no_show" | "cancelled";
export type AppointmentSource = "desk" | "website" | "ai_call" | "walk_in";

export interface Appointment {
  id: string;
  tenantId: string;
  patientId: string;
  chairId: string | null;
  doctorLoginId: string | null;
  start: string; // ISO instant
  minutes: number;
  reason: string;
  status: AppointmentStatus;
  source: AppointmentSource;
  bookingRequestId: string | null; // the website/AI request it came from
  checkedInAt: string | null;
  createdAt: string;
}

export interface VisitNotes {
  complaint: string;
  findings: string;
  xray: string;
  diagnosis: string;
  doneToday: string;
  medicines: string;
  advice: string;
  /** Structured prescription lines (feature "prescriptions"). Older visits have none. */
  rx?: RxLine[];
}
export interface RxLine { medicine: string; dose: string; when: string; days: string; note: string }
export type NoteKey = Exclude<keyof VisitNotes, "rx">;
export const NOTE_FIELDS: NoteKey[] = ["complaint", "findings", "xray", "diagnosis", "doneToday", "medicines", "advice"];

export interface ToothNote { tooth: string; note: string } // FDI numbering, "36"
export interface VisitItem { priceItemId: string; name: string; pricePaise: number; taxPct: number; qty: number; tooth: string }
export interface NextVisit { inDays: number; minutes: number; withSameDoctor: boolean; reason: string }

export interface Visit {
  id: string;
  tenantId: string;
  appointmentId: string;
  patientId: string;
  doctorLoginId: string | null;
  createdAt: string;
  updatedAt: string;
  status: "draft" | "signed";
  signedAt: string | null;
  notes: VisitNotes;
  teeth: ToothNote[];
  items: VisitItem[]; // treatment done today, from the price list; billed by reception
  plan: string; // treatment planned ahead
  nextVisit: NextVisit | null;
  deskNote: string; // the doctor's note for reception (no clinical detail)
  transcript: string; // AI notes only; cleared when signed
  aiUsed: boolean;
  sentAt: string | null; // sent to reception
  deskDoneAt: string | null; // reception finished with it (billing, next visit)
}

export interface InvoiceLine { priceItemId: string; name: string; qty: number; pricePaise: number; taxPct: number; tooth: string }
export type PayMethod = "upi" | "card" | "cash" | "other";

export interface Invoice {
  id: string;
  tenantId: string;
  number: string; // "R-0001" per clinic
  patientId: string;
  visitId: string | null;
  createdAt: string;
  createdBy: string; // login email, for the record
  lines: InvoiceLine[];
  subtotalPaise: number;
  discountPaise: number;
  taxPaise: number;
  totalPaise: number;
  paidPaise: number;
  status: "open" | "paid" | "void";
  voidReason: string;
  receiptHash: string; // sha256 of the receipt link token
}

export interface Payment {
  id: string;
  tenantId: string;
  invoiceId: string;
  at: string;
  amountPaise: number;
  method: PayMethod;
  reference: string; // UPI ref / card slip no.
  takenBy: string;
}

export interface CustomMessage { who: "ops" | "ai" | "clinic"; text: string; at: string; version?: number }
export interface CustomSite {
  id: string;
  tenantId: string;
  createdAt: string;
  updatedAt: string;
  brief: string;
  status: "building" | "review" | "approved" | "live";
  roundsIncluded: number;
  roundsUsed: number;
  extraRounds: number;
  reviewHash: string | null;
  messages: CustomMessage[];
  publishedVersion: number | null;
  publishedHtml: string | null;
  publishedAt: string | null;
}
export interface CustomVersion { id: string; projectId: string; n: number; html: string; note: string; createdAt: string }

export interface ClinicStore {
  listChairs(tenantId: string): Promise<Chair[]>;
  addChair(c: Omit<Chair, "id">): Promise<Chair>;
  updateChair(id: string, patch: Partial<Pick<Chair, "name" | "position" | "active">>): Promise<Chair>;

  listPriceItems(tenantId: string): Promise<PriceItem[]>;
  addPriceItem(p: Omit<PriceItem, "id">): Promise<PriceItem>;
  updatePriceItem(id: string, patch: Partial<Omit<PriceItem, "id" | "tenantId">>): Promise<PriceItem>;

  /** Assigns the next patient code for the clinic atomically. */
  addPatient(p: Omit<Patient, "id" | "code" | "createdAt">): Promise<Patient>;
  getPatient(id: string): Promise<Patient | null>;
  updatePatient(id: string, patch: Partial<Pick<Patient, "name" | "phone" | "gender" | "birthYear" | "medicalAlerts">>): Promise<Patient>;
  /** Name word starts, phone digits, or patient code; newest first, at most 50. */
  searchPatients(tenantId: string, q: string): Promise<Patient[]>;
  findPatientsByPhone(tenantId: string, phone: string): Promise<Patient[]>;
  countNewPatients(tenantId: string, fromIso: string, toIso: string): Promise<number>;

  addAppointment(a: Omit<Appointment, "id" | "createdAt">): Promise<Appointment>;
  getAppointment(id: string): Promise<Appointment | null>;
  updateAppointment(id: string, patch: Partial<Omit<Appointment, "id" | "tenantId" | "patientId" | "createdAt">>): Promise<Appointment>;
  /** Appointments starting in [fromIso, toIso), ordered by start. */
  listAppointments(tenantId: string, fromIso: string, toIso: string): Promise<Appointment[]>;
  listPatientAppointments(patientId: string): Promise<Appointment[]>;

  addVisit(v: Omit<Visit, "id" | "createdAt" | "updatedAt">): Promise<Visit>;
  getVisit(id: string): Promise<Visit | null>;
  getVisitByAppointment(appointmentId: string): Promise<Visit | null>;
  updateVisit(id: string, patch: Partial<Omit<Visit, "id" | "tenantId" | "appointmentId" | "patientId" | "createdAt" | "updatedAt">>): Promise<Visit>;
  listPatientVisits(patientId: string): Promise<Visit[]>;
  /** Visits sent to reception in [fromIso, toIso), newest first. */
  listSentVisits(tenantId: string, fromIso: string, toIso: string): Promise<Visit[]>;

  /** Assigns the next receipt number for the clinic atomically. */
  addInvoice(i: Omit<Invoice, "id" | "number" | "createdAt">): Promise<Invoice>;
  getInvoice(id: string): Promise<Invoice | null>;
  getInvoiceByVisit(visitId: string): Promise<Invoice | null>;
  getInvoiceByReceiptHash(hash: string): Promise<Invoice | null>;
  updateInvoice(id: string, patch: Partial<Pick<Invoice, "status" | "voidReason" | "receiptHash">>): Promise<Invoice>;
  /** Created in [fromIso, toIso), newest first. */
  listInvoices(tenantId: string, fromIso: string, toIso: string): Promise<Invoice[]>;
  listOpenInvoices(tenantId: string): Promise<Invoice[]>;
  listPatientInvoices(patientId: string): Promise<Invoice[]>;
  /** Records a payment and adds it to the bill in one step; refuses more than is due. */
  addPayment(p: Omit<Payment, "id" | "at">): Promise<{ payment: Payment; invoice: Invoice }>;
  listPayments(invoiceId: string): Promise<Payment[]>;
  listPaymentsBetween(tenantId: string, fromIso: string, toIso: string): Promise<Payment[]>;

  getCustomSite(tenantId: string): Promise<CustomSite | null>;
  getCustomSiteByReviewHash(hash: string): Promise<CustomSite | null>;
  createCustomSite(c: Pick<CustomSite, "tenantId" | "brief">): Promise<CustomSite>;
  updateCustomSite(id: string, patch: Partial<Omit<CustomSite, "id" | "tenantId" | "createdAt" | "updatedAt">>): Promise<CustomSite>;
  addCustomVersion(v: Omit<CustomVersion, "id" | "createdAt">): Promise<CustomVersion>;
  listCustomVersions(projectId: string): Promise<CustomVersion[]>; // oldest first
  listCustomSites(): Promise<CustomSite[]>; // Ops list, newest first

  /** Adds one to a per-clinic counter (e.g. AI notes this month) and returns the new value. */
  bumpCounter(tenantId: string, name: string): Promise<number>;
  getCounter(tenantId: string, name: string): Promise<number>;
}

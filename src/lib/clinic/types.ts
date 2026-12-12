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

  addAppointment(a: Omit<Appointment, "id" | "createdAt">): Promise<Appointment>;
  getAppointment(id: string): Promise<Appointment | null>;
  updateAppointment(id: string, patch: Partial<Omit<Appointment, "id" | "tenantId" | "patientId" | "createdAt">>): Promise<Appointment>;
  /** Appointments starting in [fromIso, toIso), ordered by start. */
  listAppointments(tenantId: string, fromIso: string, toIso: string): Promise<Appointment[]>;
  listPatientAppointments(patientId: string): Promise<Appointment[]>;
}

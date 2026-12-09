// Lightweight JSON-file "database" so this runs standalone with zero setup.
// Swap this module for Supabase calls when merging into the real Cusp repo —
// every function signature here maps 1:1 to a `clinics` table query.
import fs from "fs";
import path from "path";

const DB_PATH = path.join(process.cwd(), "data", "clinics.json");

export type OnboardingStatus = "draft" | "pending_review" | "approved" | "rejected";

export interface Clinic {
  id: string;
  status: OnboardingStatus;
  registeredName: string;
  contactNumber: string;
  email: string;
  brandName: string;
  logoUrl: string;
  location: string;
  mapsLink: string;
  submittedAt: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
  credentialsIssued: boolean;
  tempPassword: string | null;
}

function readAll(): Clinic[] {
  if (!fs.existsSync(DB_PATH)) return [];
  return JSON.parse(fs.readFileSync(DB_PATH, "utf-8"));
}
function writeAll(clinics: Clinic[]) {
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  fs.writeFileSync(DB_PATH, JSON.stringify(clinics, null, 2));
}

export function createClinic(partial: Partial<Clinic>): Clinic {
  const clinics = readAll();
  const clinic: Clinic = {
    id: partial.id || crypto.randomUUID(),
    status: "draft",
    registeredName: "",
    contactNumber: "",
    email: "",
    brandName: "",
    logoUrl: "",
    location: "",
    mapsLink: "",
    submittedAt: null,
    reviewedAt: null,
    reviewNote: null,
    credentialsIssued: false,
    tempPassword: null,
    ...partial,
  };
  clinics.push(clinic);
  writeAll(clinics);
  return clinic;
}

export function getClinic(id: string): Clinic | undefined {
  return readAll().find((c) => c.id === id);
}

export function updateClinic(id: string, patch: Partial<Clinic>): Clinic | undefined {
  const clinics = readAll();
  const idx = clinics.findIndex((c) => c.id === id);
  if (idx === -1) return undefined;
  clinics[idx] = { ...clinics[idx], ...patch };
  writeAll(clinics);
  return clinics[idx];
}

export function listByStatus(status: OnboardingStatus): Clinic[] {
  return readAll().filter((c) => c.status === status);
}

export function listAll(): Clinic[] {
  return readAll();
}

// Data access for Radana. Picks Supabase when SUPABASE_URL and
// SUPABASE_SERVICE_ROLE_KEY are set; otherwise uses a local JSON file
// (fine for development, NOT for production: Vercel's filesystem is read-only).
import type { Tenant, BookingRequest, AuditEntry } from "../types";
import { jsonStore } from "./json";
import { supabaseStore } from "./supabase";

export interface Store {
  listTenants(): Promise<Tenant[]>;
  getTenant(id: string): Promise<Tenant | null>;
  getTenantBySlug(slug: string): Promise<Tenant | null>;
  getTenantByDomain(host: string): Promise<Tenant | null>;
  getTenantByStudioToken(token: string): Promise<Tenant | null>;
  saveTenant(t: Tenant): Promise<Tenant>;
  addBooking(b: BookingRequest): Promise<void>;
  listBookings(tenantId: string): Promise<BookingRequest[]>;
  updateBooking(id: string, patch: Partial<BookingRequest>): Promise<void>;
  addAudit(e: AuditEntry): Promise<void>;
  listAudit(tenantId?: string): Promise<AuditEntry[]>;
}

export const store: Store =
  process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY ? supabaseStore() : jsonStore();

// Local JSON-file store for development. One file, three collections.
import fs from "fs";
import path from "path";
import type { Store } from "./index";
import type { Tenant, BookingRequest, AuditEntry } from "../types";

interface DB {
  tenants: Tenant[];
  bookings: BookingRequest[];
  audit: AuditEntry[];
}

const DB_PATH = path.join(process.cwd(), "data", "radana-dev.json");

function read(): DB {
  if (!fs.existsSync(DB_PATH)) return { tenants: [], bookings: [], audit: [] };
  return JSON.parse(fs.readFileSync(DB_PATH, "utf-8"));
}
function write(db: DB) {
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2));
}
const normHost = (h: string) => h.toLowerCase().replace(/^www\./, "").replace(/:\d+$/, "");

export function jsonStore(): Store {
  return {
    async listTenants() {
      return read().tenants.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    },
    async getTenant(id) {
      return read().tenants.find((t) => t.id === id) ?? null;
    },
    async getTenantBySlug(slug) {
      return read().tenants.find((t) => t.domain.subdomain === slug) ?? null;
    },
    async getTenantByDomain(host) {
      const h = normHost(host);
      return read().tenants.find((t) => t.domain.customDomain && normHost(t.domain.customDomain) === h) ?? null;
    },
    async getTenantByStudioToken(token) {
      return read().tenants.find((t) => t.studioToken === token) ?? null;
    },
    async saveTenant(t) {
      const db = read();
      t.updatedAt = new Date().toISOString();
      const i = db.tenants.findIndex((x) => x.id === t.id);
      if (i === -1) db.tenants.push(t);
      else db.tenants[i] = t;
      write(db);
      return t;
    },
    async addBooking(b) {
      const db = read();
      db.bookings.unshift(b);
      write(db);
    },
    async listBookings(tenantId) {
      return read().bookings.filter((b) => b.tenantId === tenantId);
    },
    async updateBooking(id, patch) {
      const db = read();
      const i = db.bookings.findIndex((b) => b.id === id);
      if (i !== -1) db.bookings[i] = { ...db.bookings[i], ...patch };
      write(db);
    },
    async addAudit(e) {
      const db = read();
      db.audit.unshift(e);
      db.audit = db.audit.slice(0, 2000);
      write(db);
    },
    async listAudit(tenantId) {
      const all = read().audit;
      return tenantId ? all.filter((a) => a.tenantId === tenantId) : all.slice(0, 200);
    },
  };
}

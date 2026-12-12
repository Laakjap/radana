// What the database must contain for this code to run. Pure data: no imports, so the
// Postgres store can use it without a circular import.
export type Check = { name: string; ok: boolean; detail: string; required: boolean };

/** Every table the migrations create. tests/health.test.ts fails if a migration adds one that isn't listed. */
export const EXPECTED_TABLES = [
  "activity_log", "appointments", "booking_requests", "care_checks", "chairs", "clinic_counters", "clinics", "custom_site_versions",
  "custom_sites", "email_log", "invoices", "logins", "memberships", "patients", "payments", "price_items", "rate_limits",
  "reserved_subdomains", "site_versions", "sites", "studio_links", "subdomain_holds", "system_state", "visits",
];
/** Columns added to existing tables by later migrations (missing ones mean a SQL file wasn't run). */
export const EXPECTED_COLUMNS: [string, string][] = [["clinics", "terms_version"], ["clinics", "terms_accepted_at"], ["clinics", "terms_accepted_by"]];

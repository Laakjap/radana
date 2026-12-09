-- Radana database schema (Supabase / Postgres).
-- Run once in the Supabase SQL editor. Choose the Mumbai (ap-south-1) region
-- when creating the project so patient data stays in India.

create table if not exists tenants (
  id uuid primary key,
  slug text unique,                 -- subdomain: slug.radana.in
  custom_domain text unique,        -- e.g. smilecare.in (stored without www.)
  studio_token text unique not null,-- magic-link token for the clinic's Studio
  status text not null,
  data jsonb not null,              -- full Tenant document (see src/lib/types.ts)
  updated_at timestamptz not null default now()
);

create table if not exists booking_requests (
  id uuid primary key,
  tenant_id uuid not null references tenants(id) on delete cascade,
  created_at timestamptz not null default now(),
  data jsonb not null
);
create index if not exists booking_requests_tenant on booking_requests(tenant_id, created_at desc);

create table if not exists audit_log (
  id uuid primary key,
  tenant_id uuid references tenants(id) on delete set null,
  at timestamptz not null default now(),
  actor text not null,
  action text not null
);
create index if not exists audit_log_tenant on audit_log(tenant_id, at desc);

-- The app talks to these tables only from the server with the service role key.
-- Row Level Security on, with no public policies, so the anon key can read nothing.
alter table tenants enable row level security;
alter table booking_requests enable row level security;
alter table audit_log enable row level security;

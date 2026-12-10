-- Radana on Supabase Postgres (Mumbai, ap-south-1).
-- Mirrors the approved data model (docs/ARCHITECTURE.md §3 and §3a) with real
-- deletion. Everything lives in the "radana" schema, which Supabase's public
-- API does not expose; the anon and authenticated roles get no access at all.
-- Only the app's server, using the database connection string, can read data.

create schema if not exists radana;
create schema if not exists extensions; -- exists on Supabase already
create extension if not exists pg_trgm with schema extensions;

revoke all on schema radana from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then execute 'revoke all on schema radana from anon'; end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then execute 'revoke all on schema radana from authenticated'; end if;
end $$;

set search_path = radana, extensions, public;

create or replace function radana.new_id(prefix text) returns text language sql volatile as
$$ select prefix || '_' || replace(gen_random_uuid()::text, '-', '') $$;

create or replace function radana.touch() returns trigger language plpgsql as
$$ begin new.updated_at := now(); return new; end $$;

-- ---------- clinics ----------
create table radana.clinics (
  id text primary key default radana.new_id('cln'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  registered_name text not null default '',
  brand_name text not null default '',
  phone text not null default '',
  email text not null default '' check (email = lower(email)),
  location text not null default '',
  area text not null default '',
  city text not null default '',
  maps_link text not null default '',
  logo_url text not null default '',
  status text not null check (status in ('draft','pending_review','changes_requested','approved','rejected','suspended')),
  plan text not null default 'core' check (plan in ('core','ai')),
  dantya_interest boolean not null default false,
  care_plan text not null default 'none' check (care_plan in ('none','basic','growth')),
  module_website boolean not null default true,
  module_tool boolean not null default false,
  module_voice boolean not null default false,
  subdomain text,
  custom_domain text,
  domain_verified boolean not null default false,
  source text not null default 'onboarding' check (source in ('onboarding','ops')),
  submitted_at timestamptz,
  reviewed_at timestamptz,
  review_note text,
  onboarding_key_hash text not null,
  constraint clinics_subdomain_key unique (subdomain),
  constraint clinics_onboarding_key_hash_key unique (onboarding_key_hash),
  constraint clinics_custom_domain_format check (custom_domain is null or custom_domain = lower(custom_domain)),
  constraint clinics_subdomain_format check (subdomain is null or (subdomain ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(subdomain) between 3 and 40))
);
-- One clinic per domain, ignoring a leading "www." (www.clinic.in and clinic.in are the same site).
create unique index clinics_custom_domain_key on radana.clinics ((regexp_replace(custom_domain, '^www\.', '')));
create trigger clinics_touch before update on radana.clinics for each row execute function radana.touch();
create index clinics_brand_name_trgm on radana.clinics using gin (lower(brand_name) gin_trgm_ops);
create index clinics_status on radana.clinics (status);
create index clinics_plan on radana.clinics (plan);
create index clinics_care_plan on radana.clinics (care_plan);
create index clinics_city on radana.clinics (city);
create index clinics_area on radana.clinics (area);
create index clinics_domain_verified on radana.clinics (domain_verified);
create index clinics_module_voice on radana.clinics (module_voice);
create index clinics_submitted_at on radana.clinics (submitted_at);

-- BR-13: clinic status moves only along the agreed path.
create or replace function radana.clinic_status_guard() returns trigger language plpgsql as $$
begin
  if new.status is distinct from old.status and not (
    (old.status = 'draft' and new.status = 'pending_review') or
    (old.status = 'pending_review' and new.status in ('approved','changes_requested','rejected')) or
    (old.status = 'changes_requested' and new.status = 'pending_review') or
    (old.status = 'approved' and new.status = 'suspended') or
    (old.status = 'suspended' and new.status = 'approved')
  ) then
    raise exception 'A clinic can''t go from "%" to "%".', old.status, new.status using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger clinics_status_guard before update of status on radana.clinics for each row execute function radana.clinic_status_guard();

-- ---------- sites (one per clinic) ----------
create table radana.sites (
  id text primary key default radana.new_id('sit'),
  clinic_id text not null references radana.clinics(id) on delete cascade,
  template text not null default 'classic' check (template in ('classic','modern','warm')),
  draft jsonb not null,
  published jsonb,
  live_state text not null default 'not_live' check (live_state in ('not_live','live','offline')),
  submitted boolean not null default false,
  submitted_at timestamptz,
  preview_token_hash text,
  published_at timestamptz,
  version integer not null default 0,
  last_generated_at timestamptz,
  constraint sites_clinic_key unique (clinic_id),
  constraint sites_preview_token_hash_key unique (preview_token_hash)
);
create index sites_live_state on radana.sites (live_state);
create index sites_submitted on radana.sites (submitted);
create index sites_published_at on radana.sites (published_at);

-- ---------- site versions (last 20 per clinic, pruned by the app) ----------
create table radana.site_versions (
  id text primary key default radana.new_id('ver'),
  clinic_id text not null references radana.clinics(id) on delete cascade,
  version integer not null,
  published_at timestamptz not null,
  published_by text not null default '',
  content jsonb not null
);
create index site_versions_clinic on radana.site_versions (clinic_id, version desc);
create index site_versions_published_at on radana.site_versions (published_at);

-- ---------- booking requests (personal data; erased after 12 months) ----------
create table radana.booking_requests (
  id text primary key default radana.new_id('bkr'),
  clinic_id text not null references radana.clinics(id) on delete cascade,
  received_at timestamptz not null default now(),
  status text not null default 'new' check (status in ('new','contacted','booked','closed')),
  mode text not null default 'whatsapp' check (mode in ('slots','whatsapp','call')),
  name text not null check (length(name) between 1 and 80),
  phone text not null check (phone ~ '^\+91[6-9][0-9]{9}$'),
  need text not null default '',
  preferred_time text not null default '',
  message text not null default '',
  consent boolean not null check (consent),
  source text not null default 'website' check (source in ('website','dantya','desk'))
);
create index booking_requests_clinic on radana.booking_requests (clinic_id, received_at desc);
create index booking_requests_status on radana.booking_requests (status);
create index booking_requests_received_at on radana.booking_requests (received_at);
create index booking_requests_phone on radana.booking_requests (phone);

-- BR-64: the received date can't be changed afterwards. BR-38: status moves.
create or replace function radana.booking_guard() returns trigger language plpgsql as $$
begin
  if new.received_at is distinct from old.received_at or new.clinic_id is distinct from old.clinic_id then
    raise exception 'A booking request''s clinic and received date can''t be changed.' using errcode = 'P0001';
  end if;
  if new.status is distinct from old.status and not (
    (old.status = 'new' and new.status in ('contacted','closed')) or
    (old.status = 'contacted' and new.status in ('booked','closed')) or
    (old.status = 'booked' and new.status = 'closed')
  ) then
    raise exception 'A request can''t go from "%" to "%".', old.status, new.status using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger booking_requests_guard before update on radana.booking_requests for each row execute function radana.booking_guard();

-- ---------- Studio logins and memberships ----------
create table radana.logins (
  id text primary key default radana.new_id('lgn'),
  email text not null check (email = lower(email) and email <> ''),
  name text not null default '',
  password_hash text not null default '',
  status text not null default 'active' check (status in ('active','disabled')),
  failed_attempts integer not null default 0 check (failed_attempts >= 0),
  locked_until timestamptz,
  session_version integer not null default 1,
  last_sign_in_at timestamptz,
  constraint logins_email_key unique (email)
);
create index logins_status on radana.logins (status);

create table radana.memberships (
  id text primary key default radana.new_id('mbr'),
  login_id text not null references radana.logins(id) on delete cascade,
  clinic_id text not null references radana.clinics(id) on delete cascade,
  role text not null check (role in ('owner','staff')),
  constraint memberships_login_clinic_key unique (login_id, clinic_id)
);
create index memberships_clinic on radana.memberships (clinic_id);
create index memberships_role on radana.memberships (role);

create table radana.studio_links (
  id text primary key default radana.new_id('slk'),
  login_id text not null references radana.logins(id) on delete cascade,
  token_hash text not null,
  purpose text not null check (purpose in ('setup','reset')),
  status text not null default 'active' check (status in ('active','used','revoked')),
  expires_at timestamptz not null,
  used_at timestamptz,
  constraint studio_links_token_hash_key unique (token_hash)
);
create index studio_links_login_status on radana.studio_links (login_id, status);

-- ---------- subdomains ----------
create table radana.subdomain_holds (
  id text primary key default radana.new_id('sdh'),
  name text not null,
  released_at timestamptz not null,
  hold_until timestamptz not null,
  from_clinic_id text references radana.clinics(id) on delete set null,
  constraint subdomain_holds_name_key unique (name)
);
create index subdomain_holds_hold_until on radana.subdomain_holds (hold_until);

create table radana.reserved_subdomains (word text primary key);
insert into radana.reserved_subdomains (word) values
  ('www'),('app'),('ops'),('admin'),('api'),('mail'),('studio'),('demo'),('help'),('blog'),
  ('radana'),('dantya'),('sites'),('preview'),('static'),('cdn'),('test'),('staging'),('support'),('status'),('docs'),('email')
on conflict do nothing;

-- ---------- activity log (append-only, never patient data) ----------
create table radana.activity_log (
  id text primary key default radana.new_id('act'),
  clinic_id text,               -- plain text, not a foreign key: the log outlives what it describes
  at timestamptz not null default now(),
  actor_type text not null check (actor_type in ('ops','login','system','public')),
  actor_login_id text,
  actor_label text not null,
  action text not null
);
create index activity_log_clinic on radana.activity_log (clinic_id, at desc);
create index activity_log_at on radana.activity_log (at desc);
create index activity_log_actor on radana.activity_log (actor_login_id, at desc);
create index activity_log_action_trgm on radana.activity_log using gin (lower(action) gin_trgm_ops);

create or replace function radana.append_only() returns trigger language plpgsql as
$$ begin raise exception 'Activity entries can''t be edited or removed.' using errcode = 'P0001'; end $$;
create trigger activity_log_append_only before update or delete on radana.activity_log for each row execute function radana.append_only();

-- ---------- care checklists (Growth clinics, one per month) ----------
create table radana.care_checks (
  id text primary key default radana.new_id('cck'),
  clinic_id text not null references radana.clinics(id) on delete cascade,
  month date not null check (extract(day from month) = 1),
  items jsonb not null default '{}'::jsonb,
  notes text not null default '',
  status text not null default 'open' check (status in ('open','done')),
  completed_at timestamptz,
  constraint care_checks_clinic_month_key unique (clinic_id, month)
);
create index care_checks_status_month on radana.care_checks (status, month);

-- ---------- small tables ----------
create table radana.rate_limits (
  key text primary key,          -- hashed visitor + site + time window; never a raw IP
  count integer not null default 0,
  updated_at timestamptz not null default now()
);
create index rate_limits_updated_at on radana.rate_limits (updated_at);

create table radana.system_state (key text primary key, value jsonb);

-- Emails sent: template, recipient and non-personal data only. Links and
-- patient details are rendered into the email and never written here (BR-50).
create table radana.email_log (
  id text primary key default radana.new_id('eml'),
  at timestamptz not null default now(),
  template text not null,
  to_address text not null,
  data jsonb not null default '{}'::jsonb,
  status text not null check (status in ('sent','failed','skipped')),
  error text
);
create index email_log_at on radana.email_log (at desc);

-- Row level security on, with no policies: even if the schema were exposed,
-- the anon and authenticated keys would read nothing.
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'radana' loop
    execute format('alter table radana.%I enable row level security', t);
  end loop;
end $$;

-- Radana Clinic v1, part A: roles, chairs, price list, patients, appointments.
-- Patient records are health data under the DPDP Act: the clinic is the data
-- fiduciary, Radana processes on its instructions. Same rules as the first
-- migration: everything in the "radana" schema, no public API access.

set search_path = radana, extensions, public;

-- Roles: owner (everything), reception (front desk), doctor (own patients and notes),
-- staff (website editing only, as before).
alter table radana.memberships drop constraint if exists memberships_role_check;
alter table radana.memberships add constraint memberships_role_check check (role in ('owner','staff','reception','doctor'));

create table radana.clinic_counters (
  clinic_id text not null references radana.clinics(id) on delete cascade,
  name text not null,
  value integer not null,
  primary key (clinic_id, name)
);

create table radana.chairs (
  id text primary key default radana.new_id('chr'),
  clinic_id text not null references radana.clinics(id) on delete cascade,
  name text not null check (length(name) between 1 and 40),
  position integer not null default 0,
  active boolean not null default true
);
create index chairs_clinic on radana.chairs (clinic_id, position);

create table radana.price_items (
  id text primary key default radana.new_id('prc'),
  clinic_id text not null references radana.clinics(id) on delete cascade,
  name text not null check (length(name) between 1 and 80),
  category text not null default '',
  price_paise bigint not null check (price_paise >= 0),
  tax_pct numeric(5,2) not null default 0 check (tax_pct >= 0 and tax_pct <= 28),
  active boolean not null default true
);
create index price_items_clinic on radana.price_items (clinic_id, category, name);

create table radana.patients (
  id text primary key default radana.new_id('pat'),
  clinic_id text not null references radana.clinics(id) on delete cascade,
  code text not null,
  created_at timestamptz not null default now(),
  name text not null check (length(name) between 1 and 80),
  phone text not null default '' check (phone = '' or phone ~ '^\+91[6-9][0-9]{9}$'),
  gender text not null default '' check (gender in ('','female','male','other')),
  birth_year integer check (birth_year is null or birth_year between 1900 and 2100),
  medical_alerts text not null default '',
  source text not null default 'desk' check (source in ('desk','website','ai_call','walk_in')),
  constraint patients_clinic_code_key unique (clinic_id, code)
);
create index patients_clinic_created on radana.patients (clinic_id, created_at desc);
create index patients_clinic_phone on radana.patients (clinic_id, phone);

create table radana.appointments (
  id text primary key default radana.new_id('apt'),
  clinic_id text not null references radana.clinics(id) on delete cascade,
  patient_id text not null references radana.patients(id) on delete cascade,
  chair_id text references radana.chairs(id) on delete set null,
  doctor_login_id text references radana.logins(id) on delete set null,
  start_at timestamptz not null,
  minutes integer not null check (minutes between 5 and 480),
  reason text not null default '',
  status text not null default 'booked' check (status in ('booked','checked_in','in_chair','done','no_show','cancelled')),
  source text not null default 'desk' check (source in ('desk','website','ai_call','walk_in')),
  booking_request_id text references radana.booking_requests(id) on delete set null,
  checked_in_at timestamptz,
  created_at timestamptz not null default now()
);
create index appointments_clinic_start on radana.appointments (clinic_id, start_at);
create index appointments_patient on radana.appointments (patient_id, start_at desc);
create index appointments_doctor on radana.appointments (doctor_login_id, start_at);

-- A patient's appointments always belong to the patient's own clinic.
create or replace function radana.appointment_guard() returns trigger language plpgsql as $$
begin
  if (select clinic_id from radana.patients where id = new.patient_id) is distinct from new.clinic_id then
    raise exception 'Appointment and patient belong to different clinics.' using errcode = 'P0001';
  end if;
  if new.chair_id is not null and (select clinic_id from radana.chairs where id = new.chair_id) is distinct from new.clinic_id then
    raise exception 'Appointment and chair belong to different clinics.' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger appointments_guard before insert or update on radana.appointments for each row execute function radana.appointment_guard();

-- Row level security on, with no policies (as in the first migration).
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'radana' loop
    execute format('alter table radana.%I enable row level security', t);
  end loop;
end $$;

revoke all on all tables in schema radana from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then execute 'revoke all on all tables in schema radana from anon'; end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then execute 'revoke all on all tables in schema radana from authenticated'; end if;
end $$;

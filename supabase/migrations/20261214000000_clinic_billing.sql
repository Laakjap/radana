-- Radana Clinic v1, part C: bills and payments.
-- Money in whole paise. A bill can be paid in parts (UPI, card, cash); what's left is the patient's due.
-- The receipt link sent to the patient carries a random token; only its hash is stored.

set search_path = radana, extensions, public;

create table radana.invoices (
  id text primary key default radana.new_id('inv'),
  clinic_id text not null references radana.clinics(id) on delete cascade,
  number text not null,
  patient_id text not null references radana.patients(id) on delete cascade,
  visit_id text references radana.visits(id) on delete set null,
  created_at timestamptz not null default now(),
  created_by text not null default '',
  lines jsonb not null default '[]'::jsonb,
  subtotal_paise bigint not null check (subtotal_paise >= 0),
  discount_paise bigint not null default 0 check (discount_paise >= 0),
  tax_paise bigint not null default 0 check (tax_paise >= 0),
  total_paise bigint not null check (total_paise >= 0),
  paid_paise bigint not null default 0 check (paid_paise >= 0),
  status text not null default 'open' check (status in ('open','paid','void')),
  void_reason text not null default '',
  receipt_hash text not null,
  constraint invoices_clinic_number_key unique (clinic_id, number),
  constraint invoices_visit_key unique (visit_id),
  constraint invoices_receipt_hash_key unique (receipt_hash),
  constraint invoices_paid_le_total check (paid_paise <= total_paise)
);
create index invoices_clinic_created on radana.invoices (clinic_id, created_at desc);
create index invoices_clinic_status on radana.invoices (clinic_id, status);
create index invoices_patient on radana.invoices (patient_id, created_at desc);

create table radana.payments (
  id text primary key default radana.new_id('pay'),
  clinic_id text not null references radana.clinics(id) on delete cascade,
  invoice_id text not null references radana.invoices(id) on delete cascade,
  at timestamptz not null default now(),
  amount_paise bigint not null check (amount_paise > 0),
  method text not null check (method in ('upi','card','cash','other')),
  reference text not null default '',
  taken_by text not null default ''
);
create index payments_clinic_at on radana.payments (clinic_id, at desc);
create index payments_invoice on radana.payments (invoice_id);

-- Payments are a ledger: never edited. (They go only when the whole clinic is removed.)
create trigger payments_append_only before update on radana.payments for each row execute function radana.append_only();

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

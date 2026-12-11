-- Radana Clinic v1, part B: doctor visits (notes, treatment done, next visit, handoff to reception).
-- Clinical notes are health data: only doctors and the owner read them; reception gets
-- the items, the next visit and the doctor's note for the desk, never the notes.
-- The consult transcript (from AI notes) is kept only until the doctor signs.

set search_path = radana, extensions, public;

create table radana.visits (
  id text primary key default radana.new_id('vst'),
  clinic_id text not null references radana.clinics(id) on delete cascade,
  appointment_id text not null references radana.appointments(id) on delete cascade,
  patient_id text not null references radana.patients(id) on delete cascade,
  doctor_login_id text references radana.logins(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  status text not null default 'draft' check (status in ('draft','signed')),
  signed_at timestamptz,
  notes jsonb not null default '{}'::jsonb,
  teeth jsonb not null default '[]'::jsonb,
  items jsonb not null default '[]'::jsonb,
  plan text not null default '',
  next_visit jsonb,
  desk_note text not null default '',
  transcript text not null default '',
  ai_used boolean not null default false,
  sent_at timestamptz,
  desk_done_at timestamptz,
  constraint visits_appointment_key unique (appointment_id)
);
create index visits_clinic_sent on radana.visits (clinic_id, sent_at desc);
create index visits_patient on radana.visits (patient_id, created_at desc);
create trigger visits_touch before update on radana.visits for each row execute function radana.touch();

-- Signed notes can't be changed; only the desk fields move after signing.
create or replace function radana.visit_guard() returns trigger language plpgsql as $$
begin
  if old.status = 'signed' and (new.notes is distinct from old.notes or new.teeth is distinct from old.teeth or new.items is distinct from old.items
      or new.plan is distinct from old.plan or new.status is distinct from old.status or new.patient_id is distinct from old.patient_id) then
    raise exception 'Signed visit notes can''t be changed.' using errcode = 'P0001';
  end if;
  if (select clinic_id from radana.appointments where id = new.appointment_id) is distinct from new.clinic_id then
    raise exception 'Visit and appointment belong to different clinics.' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger visits_guard before insert or update on radana.visits for each row execute function radana.visit_guard();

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

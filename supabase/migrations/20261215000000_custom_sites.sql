-- Custom websites built with AI by Radana Ops (₹15,000 one-time, 3 rounds of changes).
-- One project per clinic. Versions keep the cleaned HTML (no scripts); the live one is copied
-- into custom_sites.published_html. The clinic's review link carries a random token; only its hash is stored.

set search_path = radana, extensions, public;

create table radana.custom_sites (
  id text primary key default radana.new_id('cst'),
  clinic_id text not null references radana.clinics(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  brief text not null default '',
  status text not null default 'building' check (status in ('building','review','approved','live')),
  rounds_included integer not null default 3,
  rounds_used integer not null default 0,
  extra_rounds integer not null default 0,
  review_hash text,
  messages jsonb not null default '[]'::jsonb,
  published_version integer,
  published_html text,
  published_at timestamptz,
  constraint custom_sites_clinic_key unique (clinic_id),
  constraint custom_sites_review_hash_key unique (review_hash)
);
create trigger custom_sites_touch before update on radana.custom_sites for each row execute function radana.touch();

create table radana.custom_site_versions (
  id text primary key default radana.new_id('csv'),
  project_id text not null references radana.custom_sites(id) on delete cascade,
  n integer not null,
  html text not null,
  note text not null default '',
  created_at timestamptz not null default now(),
  constraint custom_site_versions_n_key unique (project_id, n)
);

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

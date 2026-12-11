-- Pricing v2 plans and the record of terms accepted at sign-up.
set search_path = radana, extensions, public;

alter table radana.clinics drop constraint if exists clinics_plan_check;
alter table radana.clinics add constraint clinics_plan_check check (plan in ('website','clinic','clinic_pro','core','ai'));
alter table radana.clinics alter column plan set default 'website';

-- Who accepted which version of the Terms of Service for the clinic, and when.
alter table radana.clinics add column if not exists terms_version text not null default '';
alter table radana.clinics add column if not exists terms_accepted_at timestamptz;
alter table radana.clinics add column if not exists terms_accepted_by text not null default '';

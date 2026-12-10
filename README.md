# Radana

The clinic platform behind radana.in: the marketing website, clinic onboarding, Ops admin (yours), Studio (each clinic's website admin) and hosted clinic websites on `clinic.radana.in` or the clinic's own domain.

Built on top of the earlier Cusp onboarding prototype. Its chat/form onboarding, preview and manual review are kept and extended.

Data: **Supabase Postgres in Mumbai** for live clinics, **AALY** for testing (until AALY confirms an India data region, a DPA and true deletion), and an in-memory store for local development. The storage layer is swappable: all three share one interface and one test suite. The app runs on **Vercel** (Mumbai). Clinics and Ops never get database or AALY credentials: only the app's server talks to the store. See `docs/PRD.md` (approved rules BR-1 to BR-67) and `docs/ARCHITECTURE.md`.

## What's in this build

| Area | Path | What it does |
| --- | --- | --- |
| Radana website | `/` | Marketing site: Dantya demo, the 9 modules (4 live, 5 coming soon), comparison, pricing, FAQ |
| Onboarding | `/onboard` | Chat or form, plan and template, live preview, submit for review. The link carries a private random key |
| Ops admin | `/ops` | Email + password + authenticator code. Clinics with filters and search, add a clinic, review, approve (creates the owner login and a one-time setup link with WhatsApp share), Studio logins (add, remove, reissue), plan, care plan, modules, address, website editor, publish, take offline, versions, booking requests, care checklist, activity, suspend |
| Ops extras | `/ops/websites`, `/ops/care`, `/ops/patients`, `/ops/activity`, `/ops/settings` | Every site; overdue care checklists; find and erase one patient's requests everywhere; activity with who did it; reserved subdomains and clean-up status |
| Studio | `/studio` | Clinic sign-in, clinic picker, set-password and forgot-password links, the 8-step editor, draft preview, submit for review, booking requests |
| Clinic sites | `<subdomain>.radana.in`, verified custom domains, or `/sites/<subdomain>` (testing, not indexed) | 3 templates, Dentist JSON-LD, SEO tags, sitemap, robots, booking form with consent |
| Daily clean-up | `/api/cron/retention` | Erases booking requests 12 months after they arrive (Vercel Cron, 02:30 IST) |

### Where the important rules live
- **Clinic wall:** `src/lib/auth/clinic-scope.ts` (`withClinic`, `ownRecord`). Every Studio API route uses it through `clinicRoute()`, and a test fails the build if one doesn't.
- **Business rules:** `src/lib/admin.ts` (Ops), `src/lib/studio.ts` (clinics), `src/lib/booking.ts`, `src/lib/retention.ts`, `src/lib/checks.ts`, `src/lib/subdomains.ts`.
- **Logins:** `src/lib/auth/` (Argon2id via `@node-rs/argon2`, sealed cookies via `iron-session`, authenticator codes via `otplib`).
- **Data:** `src/lib/store/` (`postgres.ts` for Supabase, `aaly.ts` for AALY, `memory.ts` for local development, all with the same unique keys). Schema: `supabase/migrations/`.
- **AALY side:** `aaly/` (schema, Python Functions, email templates, runbook).

## Run it locally

```bash
npm install
cp .env.example .env.local   # set SESSION_SECRET, CRON_SECRET, IP_HASH_SALT
(cd scripts/ops-credentials && npm ci && node index.mjs)   # creates your Ops values; paste them into .env.local
npm run dev
```

Without AALY settings the app keeps its data in memory (saved to `data/radana-dev.json`; delete it to start fresh). Emails are not sent locally.

## Tests

```bash
npm test
```

```bash
python3 -I aaly/tests/test_functions.py
```

The same tests against Postgres (a local database, rebuilt from the migration on every run; it refuses a Supabase address):

```bash
TEST_DATABASE_URL=postgres://postgres:PASSWORD@localhost:5432/radana_test npm run test:postgres
```

`npm run build` runs the tests first, so a broken rule stops the build.

## Deploy

Live clinics: `supabase/README.md` (create the Mumbai project, run the migration, add the connection string to Vercel). Testing on AALY: `aaly/README.md` (not set up yet: waiting for AALY's region and DPA answer). Every Vercel Production setting, with where to get it and a Mac guide for the Ops sign-in values: `docs/VERCEL-ENV.md`.

## Not built yet

- **Photo uploads.** Studio takes https image links for now.
- **Clinic tool** (reception desk, doctor view, payments): later phase, shown as "coming soon".
- **Dantya live calling:** a separate project. Ops has only the on/off switch.
- **Privacy and Terms: final wording.** `/privacy` and `/terms` are live as drafts (marked "Draft, pending legal review", not indexed), built from `docs/PRIVACY-NOTICE-POINTS.md`. Highlighted gaps (company name, Grievance Officer, response time, retention after a clinic leaves, billing terms, liability, courts) need filling in, and the wording needs a lawyer's review (DPDP) before real patient data.

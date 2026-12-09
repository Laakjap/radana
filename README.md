# Radana

The clinic platform behind radana.in: the marketing website, clinic onboarding, Ops admin (yours), Studio (each clinic's website admin) and hosted clinic websites on `clinic.radana.in` or the clinic's own domain.

Built on top of the earlier Cusp onboarding prototype. Its chat/form onboarding, preview and manual review are kept and extended.

Backend: **AALY** (data, files, emails). The app runs on **Vercel**. Clinics and Ops have no AALY credentials: the app's server is the only thing that talks to AALY. See `docs/PRD.md` (approved rules BR-1 to BR-67) and `docs/ARCHITECTURE.md`.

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
- **Data:** `src/lib/store/` (`aaly.ts` for AALY, `memory.ts` for local development and tests, with the same unique keys).
- **AALY side:** `aaly/` (schema, Python Functions, email templates, runbook).

## Run it locally

```bash
npm install
cp .env.example .env.local   # set SESSION_SECRET, CRON_SECRET, IP_HASH_SALT
node scripts/ops-credentials.mjs   # creates your Ops values; paste them into .env.local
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

`npm run build` runs the tests first, so a broken rule stops the build.

## Deploy

See `aaly/README.md` for the AALY setup (not done yet: waiting for AALY's region and DPA answer) and `docs/ARCHITECTURE.md` §6 for every Vercel setting.

## Not built yet

- **Photo uploads.** Studio takes https image links for now.
- **Clinic tool** (reception desk, doctor view, payments): later phase, shown as "coming soon".
- **Dantya live calling:** a separate project. Ops has only the on/off switch.
- **Privacy and Terms pages** for radana.in: write them, ideally with a lawyer (DPDP), before taking real patient data.

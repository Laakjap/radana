# Radana v1: Architecture (v2, 2026-12-09)

Implements PRD v3. Status: **§8 approved 2026-12-09** (user: "Approved: 1, 4, 5. Changes on 2 and 3, plus three notes ... Update section 8 with these and mark it approved."). The §3a search list is to be shown to the user once more before anything is created. Nothing is created on AALY until the data-region/DPA answer is in.

---

## 1. Shape of the system

```
 Browser (public / clinic / you)
        │  only ever talks to ↓
 Vercel: one Next.js app (App Router, SSR + cache)
   ├─ radana.in ..................... marketing (pre-rendered)
   ├─ radana.in/start ............... onboarding (chat + form)
   ├─ *.radana.in, custom domains ... clinic sites (cached, host-based routing in middleware)
   ├─ radana.in/sites/<slug> ........ test path (noindex)
   ├─ radana.in/preview/<token> ..... private draft preview (noindex)
   ├─ radana.in/studio .............. clinic Studio (own sign-in)
   ├─ radana.in/ops ................. Ops (password + authenticator code)
   └─ /api/* ........................ server routes; hold the AALY server key
        │  one server key per environment
 AALY project "radana" (backend)
   ├─ data (entities below), files (photos/logos), emails
   └─ Functions: server-only gate, status rules, publish checks, cleaning, emails
```

**The key decision:** **no clinic and no Ops person holds AALY credentials.** Both logins live on Vercel. AALY has exactly one account that can touch data in each workspace: Radana's **server account**, whose key exists only in Vercel's environment settings.

Why:
- AALY's password reset only sends a code by email. A WhatsApp-able "set your password" Studio link needs our own login system.
- AALY has no two-step sign-in. Ops gets it on Vercel.
- The clinic-to-clinic wall gets simpler and stronger: a clinic can't call the backend at all, because it has nothing to call it with.

## 2. Workspaces (AALY tenants)

| AALY workspace | Used by | Server account |
|---|---|---|
| **Test** (automatic) | Vercel *Preview* deployments, my tests, seed data | `test@example.com` + API key |
| **Live** (automatic, "Radana") | Vercel *Production* | a dedicated server user (e.g. `server@radana.in`) + API key. One-time 5-minute setup, guided |

- Settings: single-tenant, public signup **off**, email verification off. No AALY self-signup is used.
- Sender name: "Radana". Reply-to: your support address.

## 3. Data model

There's one entry per kind of record. Fields marked **S** can be searched or filtered (permanent), **U** are unique (permanent). `ref` is a link to another record.

| Record | Fields | Notes |
|---|---|---|
| **clinics** | registeredName; brandName **S**; phone; email (lowercase); area **S**; city **S**; mapsLink; status **S** (onboarding, in_review, changes_requested, approved, rejected, suspended); reviewChecks (object); opsNote; plan **S** (core, ai); dantyaInterest; carePlan **S** (none, basic, growth); moduleWebsite **S**, moduleTool, moduleVoice **S**; subdomain **U S**; customDomain **U S**; domainVerified **S**; source (onboarding, ops); submittedAt **S** | One per clinic |
| **sites** | clinic (ref) + clinicKey **U**; template; draft (object: brand, details, doctors, services, photos, stories, faqs, booking, seo); published (object); liveState **S** (not_live, live, offline); submitted **S**; submittedAt; checks (object); checkStatus **S** (blocked, warnings, clean); previewTokenHash **U**; publishedAt **S**; version | One per clinic. Draft and live content are kept side by side |
| **site_versions** | clinic (ref) **S**; version; content (object); publishedAt **S** | Last 20 per clinic, pruned on publish |
| **booking_requests** | clinic (ref) **S**; status **S** (new, contacted, booked, closed); mode; name; phone **S** (exact, normalised to +91XXXXXXXXXX); service; message; preferredAt; consent; receivedAt **S**; erasedAt | `receivedAt` is the created date, set by our server when the request arrives. Always set by our server (BR-64). The clean-up's own clock can be moved forward in the Test workspace only, which is how the 12-month rule is tested |
| **logins** | email **U S** (stored lowercase); name; passwordHash (hidden); status **S** (active, disabled); failedAttempts; lockedUntil; sessionVersion; lastSignInAt | Studio people. Our own login, not an AALY user |
| **memberships** | login (ref) **S**; clinic (ref) **S**; role **S** (owner, staff); membershipKey **U** (login+clinic) | Login ↔ clinic. On removal the key is rewritten to `x-<id>`, then removed, so the pair can be re-added later |
| **studio_links** | login (ref) **S**; tokenHash **U**; purpose (setup, reset); status **S** (active, used, revoked); expiresAt; usedAt | Only hashes are stored. Setup lasts 7 days, reset 1 hour; both work once |
| **subdomain_holds** | name **U S**; releasedAt; holdUntil **S**; fromClinic (ref) | A released subdomain is blocked for 6 months |
| **activity_log** | clinic (ref) **S**; actorType **S** (ops, login, system, public); actorLogin (ref to logins) **S**; action **S**; details (object, never patient data); at **S** | Append-only |
| **care_checks** | clinic (ref) **S**; month **S** ("2026-12"); monthKey **U** (clinic+month); items (object); notes; status **S** (open, done); completedAt | Growth clinics only. "Overdue" means open and its month is before this month |
| **rate_limits** | key **U** (hashed visitor + site + window); count | Atomic counter. The visitor's IP is hashed, never stored |
| **reserved_subdomains** | word **U** | Editable in Ops |
| **system_state** | key **U**; value (object) | e.g. when the clean-up last ran |
| *files* (built-in) | | Logos and photos |

I'll run AALY's data-model review on this before creating anything, and fix every warning.

### 3a. Final list of searchable / filterable details (permanent)

| Record | Filter or search by |
|---|---|
| Clinics | name (start of word), status, plan, care plan, city, area, subdomain, custom domain, domain verified, voice module, submitted date |
| Sites | clinic (one each), live state, submitted, check status, published date |
| Site versions | clinic, published date |
| Booking requests | clinic, status, created date (`receivedAt`), patient phone (exact match, stored as +91XXXXXXXXXX) |
| Logins | email (lowercase), status |
| Memberships | login, clinic, role |
| Studio links | login, status |
| Activity log | clinic, action, date, who did it (a login or Ops) |
| Care checklists | clinic, month, status (open, done) |
| Subdomain holds | name, hold-until date |

**Approved 2026-12-09** with three additions (patient phone, who did it, checklist status). User: "List approved with three additions".

**Unique** (also permanent): clinic subdomain, clinic custom domain, login email, membership (login + clinic), site per clinic, link token, care checklist per clinic-month, subdomain hold name, reserved word, rate-limit key.

## 4. Where each rule lives

**Layer A, the AALY server-only gate** (`functions/guards/server_only.py`). This runs before every read and write on every record type above, plus users and files. If the caller isn't the server account of its own workspace, the request is refused. It also refuses any edit or delete of activity log entries, whoever asks.

**Layer B, Vercel scoping:**
- `web/lib/studio/clinic-scope.ts`: `withClinic()` reads the clinic from the signed Studio session cookie, never from the request. Every query is built with that clinic, and any record ID in the request is loaded and checked against it, so a mismatch gives "not found". A build check fails if any `/api/studio/*` route skips `withClinic()`.
- `web/lib/ops/auth.ts`: password and authenticator code, lockout, and a signed Ops session.

| Rule | Where it's enforced | How it's tested |
|---|---|---|
| BR-1, 2, 3 own clinic only; ID swaps give "not found" | Layer B `withClinic()` | Clinic A's session tries B's site, draft, versions, checks and requests by every route: list, read, edit, submit, status change |
| BR-4 no direct backend access | Layer A gate. Clinics have no backend credentials at all | A second, non-server test user calls every record type with every method and is refused. A Studio password is refused by AALY sign-in |
| BR-5 clinic can't change admin fields | Layer B: Studio routes only accept draft and request-status fields (allow-list) | Studio PATCH carrying status, plan, subdomain and similar fields is refused |
| BR-6 Ops only, 2-step, lockout | Layer B `ops/auth.ts` | Wrong code, no code, and 5 failures cause a 15-minute lock |
| BR-7 suspended clinic blocked | Layer B sign-in + session version bump | Suspend, then the old session and a new sign-in both fail |
| BR-8 onboarding validation | Vercel validation + AALY field rules (patterns) | Bad phone, email and maps link |
| BR-9, 10 subdomain format, reserved words | AALY unique + pattern; reserved list checked server-side | Taken, reserved and badly formatted names |
| BR-11, 39 Ops emails | AALY after-save Function (async) on clinics and sites | Email record created with the right template |
| BR-12, 13 review note, status moves | AALY before-save Function `clinics/status_rules.py`, which checks old → new status | Every allowed and refused move |
| BR-14, 15 Studio link 7 days, single use, reissue kills old | Vercel link service + unique token hash | Used, expired and reissued links |
| BR-16, 17, 18 domains | AALY unique; Vercel serves a custom domain only when domainVerified is on | Duplicate domain; unverified domain gives "not available" |
| BR-19 to 24 publish rules | AALY before-save Function `sites/publish_checks.py` (the only source of truth; also exposed as a "check this draft" endpoint the editors call live) | One test per blocker, each ad word, mixed case |
| BR-25 warnings never block | Same function | Warnings-only draft publishes |
| BR-26 edit clears submission | AALY before-save on sites: any draft change sets submitted to false | Submit, edit, then submitted is false |
| BR-27 last 20 versions, copy into draft | AALY after-save prune + Vercel copy route | 22 publishes leave 20; copy changes the draft, not the live site |
| BR-28, 29, 43 offline, suspend, cache refresh, contrast | Vercel cache tags refreshed on publish, offline, suspend and reinstate; contrast helper | Time-to-update ≤ 60 seconds; contrast unit tests |
| BR-30, 31, 32 cleaning, https images, story consent | AALY before-save `shared/sanitize.py` + Vercel render filter | Script tags, `http:` images, unconsented story never rendered |
| BR-33 to 36 booking form, consent, closed sites, limits | Vercel booking route + rate_limits atomic counter | 6th request in an hour refused; offline, demo and preview sites refused |
| BR-37 clinic email | Sent by the app when the request is saved. It says "New booking request, open Studio to view" with the Studio link, and holds no patient details (§11) | Email record exists; no email body contains the patient's name or phone |
| BR-38 request status moves | AALY before-save on booking_requests | Allowed and refused moves |
| BR-40 activity log | Vercel writes an entry per action; gate makes entries append-only | Edit and delete attempts refused |
| BR-41, 42 SEO and noindex | Vercel rendering | HTML checks per page type; sitemap contents |
| BR-44 12-month erase | Vercel Cron (daily 02:30 IST) calls `/api/cron/retention`, which wipes personal fields then removes the request | Seed requests today, then run the clean-up with its clock set 11 and then 13 months ahead. Only the second run erases them. The clock override works only in the Test workspace (Preview); Production refuses it |
| BR-45 cleanup protected, repeatable, monitored | `CRON_SECRET` check; "older than" query; system_state timestamp | No key gives a refusal; a second run changes nothing; Ops warning after 48h |
| BR-46 erase one now | Ops route, same erase routine | Details gone; log has no patient data |
| BR-47 radana.in ad words | Build-time check on the marketing text | The build fails on a seeded "best" |
| BR-48, 49 care checklist, tool label | Unique month key; no routes behind the tool module | Duplicate month refused |
| BR-51 to 54 multi-clinic logins | Layer B `withClinic()`: the session holds the login and the selected clinic. **Every** Studio request looks up membershipKey (login+clinic) by exact match, which is lag-free and never cached; no membership gives "not found" | A login in A+B tries C by every route; remove a membership mid-session and the next request fails while the other clinic still works |
| BR-55 Ops-only memberships | Membership routes exist only under /api/ops | Studio attempt refused |
| BR-56 lowercase emails | AALY `sanitize` lowercases email on logins and clinics; the unique check ignores case | Mixed-case duplicate refused; sign-in works in any case |
| BR-57 hyphens | AALY field pattern `^[a-z0-9]+(-[a-z0-9]+)*$`, 3–40 characters | Leading, trailing and double hyphens refused |
| BR-10 + reserved list | AALY `subdomain_rules` (before save on clinics) checks reserved words: www, app, ops, admin, api, mail, studio, demo, help, blog, plus radana, dantya, sites, preview, static, cdn, test, staging, support, status, docs, email (editable in Ops) | Each word refused |
| BR-58 6-month hold | `subdomain_rules` refuses a name with an active hold; an after-save Function writes or renews the hold when a subdomain changes or a clinic is removed | Release, then reuse is refused; a hold that has ended allows reuse |
| BR-59 lockout | `logins.failedAttempts` atomic counter + lockedUntil | 5 failures lock the login; the correct password still fails for 15 minutes, then works |
| BR-60 reset links | Random 32-byte token, only its SHA-256 hash stored; 1 hour; status flips to used atomically; a new link revokes old ones | Reuse, expired link, old link after a new one |
| BR-61 suspended clinic | `withClinic()` checks clinic status on every request | Suspended clinic refused; the login's other clinic works |
| BR-62 session expiry | Sealed session cookie with a fixed expiry (Studio 12h, Ops 8h) plus a sessionVersion check | Expired cookie sends you to sign-in; a password reset ends old sessions |
| BR-63 approval adds owner | Ops approve route | New email gets a setup link; existing login gains the clinic |
| BR-64 created date set by server only | Vercel booking route never reads it from the body (zod strips unknown keys); AALY `sanitize` always overwrites `receivedAt` with the server's time on POST (no exceptions, not even for tests) and refuses it on PATCH | POST with a 2020 created date stores today's; PATCH of the created date refused |
| BR-65 erase one patient everywhere | Ops "Erase patient": phone normalised, exact-match lookup across all clinics, same wipe-then-remove as BR-44 | Seed 3 requests in 2 clinics with one phone written 3 ways; all erased; others untouched |
| BR-66 who did it | Log writer always sets actorType and actorLogin from the session, never the request | Staff login edit shows that login |
| BR-50 no patient data in logs or emails | Log writer allow-list; email private data | Inspect the stored log and email records |

## 4a. Login and security libraries (no hand-rolled crypto)

| Job | Library |
|---|---|
| Password hashing | `@node-rs/argon2` (Argon2id, OWASP parameters) |
| Sessions | `iron-session` (sealed, httpOnly, Secure, SameSite=Lax cookies) |
| Authenticator codes (Ops) | `otplib` (TOTP, RFC 6238). Accepts the current code and the one just before it, so a code typed as it changes still works. A code can't be used twice (the last used time step is stored). |
| Link tokens | Node `crypto.randomBytes(32)`; stored as SHA-256 hash; compared with `timingSafeEqual` |
| Input validation | `zod` on every route |
| HTML stripping (AALY side) | `nh3` (Rust `ammonia` binding), allowing no tags at all |
| CSRF | SameSite cookies + Origin check on every state-changing route |

## 5. AALY Functions and endpoints (as built: `aaly/functions/`, `aaly/schema.json`)

| Name | On | When | What |
|---|---|---|---|
| gate.server_only | every record type | before, all methods, order 10 | Layer A gate: only the workspace's server user gets through (BR-4) |
| sanitize.sanitize | every record type | before POST/PATCH/DELETE, order 20 | Strip HTML and control characters, length limits, https images, lowercase emails, server-set `receivedAt` and `at`, consent required, activity log append-only (BR-30, 31, 34, 40, 56, 64) |
| clinics.status_rules | clinics | before POST/PATCH, order 30 | Status moves, note required for "changes requested" (BR-12, 13) |
| clinics.subdomain_rules | clinics | before POST/PATCH, order 40 | Format, reserved words, active holds (BR-9, 10, 57, 58) |
| sites.site_rules | sites | before POST/PATCH, order 30 | Publish checks whenever the published content changes (BR-19 to 24) |
| bookings.request_status_rules | booking_requests | before PATCH, order 30 | Status moves (BR-38) |
| `POST /sites/check` (sites.check) | endpoint | sync | The publish checks on a draft, without saving |

**Emails** (templates in `aaly/templates/`): `booking_new`, `studio_reset`, `ops_onboarding_submitted`, `ops_site_submitted`. All are sent by the app through AALY's notifications at the moment of the action; no email contains patient details (§11); a password link is the only private value, sent in `secretData`, which AALY never stores (BR-50). The limit is 100 an hour for the whole live workspace, so switch to your own SMTP before scale.

## 6. Secrets and settings (you enter every value; none pass through chat)

| Where | Key | What |
|---|---|---|
| Vercel (Production) | `AALY_API_BASE`, `AALY_SERVER_KEY` | Live workspace server key |
| Vercel (Preview) | same names | Test workspace server key |
| Vercel | `SESSION_SECRET` | Signs Studio and Ops session cookies |
| Vercel | `OPS_EMAIL`, `OPS_PASSWORD_HASH`, `OPS_TOTP_SECRET` | Your Ops login. I give you a one-line command that creates the hash and the authenticator QR code on your own machine |
| Vercel | `CRON_SECRET` | Protects the daily clean-up |
| Vercel | `VERCEL_API_TOKEN`, `VERCEL_PROJECT_ID`, `VERCEL_TEAM_ID` | Optional, for "Add to Vercel" and the DNS check |
| Vercel | `IP_HASH_SALT` | For rate limits |
| AALY variables | `SERVER_USER_ID` | The workspace's dedicated server user, the only caller the gate lets through. Not secret |
| Vercel | `APP_ORIGIN` | Optional. The app's own address for links in emails and Ops (e.g. https://radana.in) |

## 7. Code and deploys

- Repo: your private `radana`. Layout: `web/` (Next.js), `functions/` (AALY Python, deployed by me), `scripts/` (export, setup), `docs/`, `tests/` (isolation and rule tests that run against the Test workspace).
- I push to a `claude/...` branch. Vercel builds a Preview against the Test workspace, and you merge to `main` for Production.
- **Access I need:** the Claude GitHub App installed on `radana` (claude.ai/connect-github → install on that repo only), then your GitHub username so I can attach `<you>/radana` to this session with push rights. Nothing else.

## 8. Hard-to-change decisions (approved 2026-12-09)

1. **Approved.** One Radana workspace, clinics as records. No clinic or Ops credentials on AALY; both logins live on Vercel.
2. **Approved with change.** Logins and clinics are joined by **memberships** (owner or staff). One login can belong to several clinics and picks one after sign-in; a clinic can have several logins. Ops adds memberships in v1, with no invite flow. Login email is unique across Radana and stored lowercase.
3. **Approved with change.** The search and filter list is §3a, approved with three additions on 2026-12-09.
4. **Approved with additions.** Subdomains are unique, lowercase, 3–40 characters, with no leading, trailing or double hyphens. The reserved list is in §4. A released name is held for 6 months. radana.in DNS moves to Vercel. **Before switching nameservers,** copy every existing record into Vercel DNS, especially MX, SPF, DKIM and DMARC for radana.in email, then check mail still flows. Add the same records again when you set up radana.in email (and SMTP for AALY sending).
5. **Approved.** Erasure means wipe, then remove.

## 9. Known limitations (carried from the PRD)

- Data region and DPA unconfirmed. This blocks setup.
- No AALY hard delete (see 8.5).
- AALY sender limit: 100 emails an hour.
- No live updates; inboxes poll every 30 seconds.
- Search matches the start of words only.
- The daily clean-up depends on Vercel Cron. If a run is missed, the next one catches up, and Ops shows a warning.

## 10. Changes made while building (2026-12-09)

1. **Approved 2026-12-09.** User: "Approved: add the hashed onboarding key to clinics as a permanent search field." **One new permanent field: clinics `onboardingKeyHash` (unique, searchable).** The private onboarding link carries a random key, not the clinic's record number (record numbers are sequential and guessable). The app finds the clinic by the key's hash, so this field needs the unique and search attributes. It is not in the list approved in §3a.
2. **Emails are sent by the app, not by after-request Functions.** An after-request Function can't tell a fresh submit from a later save of a site that is still submitted, so it could email Ops repeatedly. The app sends each email once, at the moment of the action. `notify_clinic_booking` and `notify_ops` were dropped.
3. **Version pruning and the 6-month subdomain hold are done by the app's server code** (`src/lib/store/aaly.ts`, `src/lib/admin.ts`), so `prune_versions` and `subdomain_release` were dropped. AALY's `subdomain_rules` still refuses a held name.
4. **care_checks `month` is a date** (first of the month) so "before this month" is a simple date filter.
5. **logins `passwordHash` is a normal field, not hidden**: hidden fields can't be read back, and the server must read the hash to check a password. Only the server key can read any record (Layer A).
6. **No `nh3` dependency** in the Functions: every text field is plain text, so all tags are stripped rather than allow-listed. Nothing needs vendoring into the bundle.
7. **Previews.** Ops and Studio see the saved draft on their own signed-in preview pages. The shareable private preview link is created by Ops ("New preview link"), shown once, and only its hash is stored.
8. **Ops authenticator codes: one step of grace and no reuse (fixed 2026-12-09).** The first build accepted only the current 30-second code. A code typed just as it changed was refused, and the same code could be used twice within its 30 seconds. This was also the intermittent test failure: the Ops sign-in test failed whenever it started within about 30 ms of a code change. Ops tests now run on a fixed clock, as does the rate-limit test (so an hour or day can't roll over mid-test).

## 11. Live clinics run on Supabase Postgres in Mumbai (decided 2026-12-09)

**User, 2026-12-09:** "keep the storage layer swappable and add a third backend for Supabase Postgres (Mumbai region), with tables, unique rules and indexes matching the approved search list, and the same tests run against it. Until AALY confirms India data region, a DPA and true deletion, real clinics will run on Supabase. AALY stays for testing."

**What this means**

| Where | Store | Why |
|---|---|---|
| Production (radana.in, real clinics) | Supabase Postgres, Mumbai (ap-south-1) | Data stays in India, there is a DPA, and erasure is a real `DELETE` |
| Preview / testing | AALY Test workspace, or Supabase pointing at a test project | AALY's open questions don't apply to sample data |
| Your laptop | In-memory (or a local Postgres) | No setup needed |

- **Swappable.** One `Store` interface (`src/lib/store/index.ts`), three backends: `postgres.ts`, `aaly.ts` and `memory.ts`. `STORE_BACKEND` picks one. Without it, `DATABASE_URL` selects Supabase, the AALY keys select AALY, and otherwise the app uses memory.
- **Production guard.** When `VERCEL_ENV=production`, the app refuses to start on any backend except Supabase, so real clinic data can't land on AALY by mistake.
- **Same tests.** `npm test` runs the suite on the in-memory store. `npm run test:postgres` runs the same 64 tests on a local Postgres built from the real migration, plus 10 database-only checks: the triggers, real deletion, concurrent rate limits and single-use links.

**Schema** (`supabase/migrations/20261209000000_radana.sql`). It mirrors the AALY schema and the approved search list in §3a, plus the §10.1 addition:

- **Clinics (`clinics`):**
  - Unique: `subdomain`, custom domain (ignoring a leading `www.`) and `onboarding_key_hash`.
  - Indexed: status, plan, care plan, city, area, domain verified, Dantya voice and submitted date.
  - A trigram index on the clinic name supports start-of-word search.
  - A check enforces the subdomain format.
- **Other tables:**
  - `sites`: one per clinic; the preview token hash is unique.
  - `booking_requests`: indexed by clinic, status, received date and phone. Checks enforce the phone format and consent.
  - `logins`: unique lowercase email. `memberships`: unique (login, clinic).
  - `studio_links`: the token hash is unique. `subdomain_holds`: the name is unique.
  - `care_checks`: unique (clinic, month); the month is a date on the 1st.
  - `reserved_subdomains`, `activity_log`, `rate_limits`, `system_state`, `email_log`.
- **Enforced by the database itself:**
  - The clinic status moves.
  - The booking status moves.
  - A booking's received date and clinic can never change (BR-64).
  - The activity log is append-only.
- **Locked down:**
  - Tables live in their own `radana` schema, which Supabase's public API doesn't expose.
  - The `anon` and `authenticated` roles have no rights.
  - Row-level security is on for every table with no policies, so only the server's database connection can read anything.
  - Ids are random (`cln_` + 32 hex characters), not sequential.
- **Erasure is real.** Erasing a booking request or a patient, and removing a membership or a clinic, are `DELETE`s, and dependent rows cascade. *Supabase's backups keep a copy until they age out* (about 7 days on Pro; point-in-time recovery, if you turn it on, keeps it for its window). **Approved 2026-12-09**, user: "Privacy notice: yes, mention the ~7-day backup window." The wording is in `docs/PRIVACY-NOTICE-POINTS.md`.
- **Email.** On Supabase, emails go out over SMTP through **Zoho ZeptoMail, India data centre** (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM`; setup in `supabase/README.md` §4). `email_log` records the template, the recipient and the allowed fields. If `SMTP_HOST` is empty, emails are logged as `skipped`.
- **No patient details in any email (decided 2026-12-09).** User: "no patient details in any email. The clinic's booking email says only "New booking request, open Studio to view" with the Studio link. Same for Ops emails: clinic name and action only. Add a test rule that no email body contains a patient name or phone."
  - Each template has a fixed list of allowed fields (`src/lib/email/templates.ts`). `booking_new` takes only the Studio link, and the Ops emails take only the clinic name. Every store refuses anything else.
  - The only private value an email may carry is a password link.
  - `tests/emails.test.ts` runs the main flows and checks every email body for the patient's name and phone in any format.

**Who processes clinic data (sub-processors).** Supabase (AWS ap-south-1, Mumbai) stores it. Vercel (functions pinned to `bom1`, Mumbai, by `vercel.json`) runs the app. Zoho ZeptoMail (India data centre) delivers emails, which contain no patient details. Sign the DPAs of Supabase, Vercel and Zoho from their dashboards.

**What still waits on AALY.** Nothing has been created on AALY. If AALY later confirms an India region, a DPA and true deletion, moving live clinics there is a change to `STORE_BACKEND` plus a one-off copy of the data, with no app changes.

**This replaces** §9's first two limitations for live clinics. On Supabase, the data region and DPA are settled, and deletes are real.

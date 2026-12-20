# Radana Clinic v1: plan and build record

The clinic software (Owner, Reception and Doctor logins) is Radana's main product.
This file records what was planned, what is built, and what is still to come.
Update it in every pull request that touches the clinic software.

Design: the "Radana Clinic v1" row (artboards 14–19) on the Radana design canvas.
Pricing and margins: the "Pricing v2" section of the pilot plan doc.

## Decisions

| Date | Decision |
| --- | --- |
| 12 Dec 2026 | Price per clinic with a chair cap: Clinic ₹3,499 (3 chairs), Clinic Pro ₹7,999 (no limit), Website ₹1,199, AI receptionist +₹7,999 (300 min), custom website ₹15,000 one-time with 3 rounds of changes. 20% buffer on every running cost; target 72–81% gross margin. |
| 12 Dec 2026 | Roles: owner (everything), reception (front desk, no clinical notes), doctor (own patients and notes), staff (website only, as before). Owners appear as doctors because most owners treat patients. |
| 12 Dec 2026 | AI notes for doctors: record only with the patient's agreement; audio deleted once the doctor signs; reception never sees notes. |
| 12 Dec 2026 | Clinic records (health data) live only on Supabase Postgres in Mumbai. The AALY test backend refuses them. |
| 12 Dec 2026 | Every opening of a patient record is written to the activity log by patient code (P-0007), never by name. |
| 12 Dec 2026 | Money is stored in whole paise. Most dental treatment carries no GST; tax is set per price-list item by the clinic. |

## Build status

| Part | What | Status |
| --- | --- | --- |
| A | Roles; owner adds people (own login each, setup link by email and WhatsApp); chairs with plan cap; price list with common treatments; patients (P-codes, search by name, mobile or code, medical alerts); Today calendar by chair; booking, walk-ins, check-in, in chair, done, no-show, cancel, move; clash check per chair and per doctor; website and AI-call requests onto the calendar; doctor's day list; patient record with visit history | Built (PR "Radana Clinic part A") |
| B | Doctor screen: in-chair view, AI notes (record with consent, Sarvam speech-to-text, Claude drafts notes by tooth, doctor signs), treatment done from the price list, plan ahead, next visit, "Send to reception"; reception's "From doctors" panel with "Book next visit"; notes on the patient record for doctors and owner only | Built (PR "Radana Clinic part B") |
| C | Billing: bill from the doctor's handoff or at the desk, price change per bill, discount (before tax), UPI / card / cash / other, part payments and dues, receipt link for the patient, WhatsApp receipt and appointment reminder, Bills and dues page, owner-only cancel | Built (PR "Radana Clinic part C") |
| D | Owner overview (owners land here): collected and billed, dues, seen, new patients, walk-ins, no-show rate, by doctor (seen, no-shows, billed, notes signed), where patients came from, plan use (chairs, AI notes), recent activity; today, last 7 days, this month | Built (PR "Radana Clinic part D") |
| E | Ops "Build with AI": brief, chat-built versions, round counter (first design free, 3 rounds, extra rounds ₹2,500 with a tick), desktop/phone preview, private review link where the clinic approves or asks for changes, ad-rule check before publishing, publish and take down | Built (PR "Build with AI") |
| F1 | Pricing v2 on radana.in, onboarding and Ops; plans website / clinic / clinic_pro (earlier core and ai still valid); Clinic plans switch the clinic software on; chair and AI-note limits by plan; terms accepted at sign-up (required tick) or by the owner in Studio, recorded with version, time and who; Ops sees it on the clinic page | Built (PR "Pricing v2 and terms") |
| F2 | "See how it works" clickable demo (6 steps, sample clinic); tooth chatbot answering from a fact sheet, with fixed answers when the AI is off; leads saved for Ops (Ops → Leads) | Built (PR "Demo and tooth chatbot") |

## Part A details

- Ops switches Radana Clinic on per clinic (Ops → clinic → Plan → "Radana Clinic"). Until then clinic screens say it isn't on the plan.
- Sign-in lands each role on its own screen: reception and owner on Today, doctors on My list.
- Chair cap: 3 on Website/Clinic. Until plans v2 (part F), the Growth plan acts as Clinic Pro (no limit).
- New tables: chairs, price_items, patients, appointments, clinic_counters (migration 20261212000000_clinic_v1.sql). Row-level security on, no public access.
- Tests: tests/clinic-desk.test.ts, run on the memory store and on Postgres.

## Part B details

- "Call to chair" on My list opens the visit screen and moves the patient into the chair.
- AI notes: the browser records in 25-second pieces (Sarvam's limit is 30 s a request); each piece is transcribed in English and dropped. "Stop and draft notes" asks Claude for a draft that only fills empty fields, so the doctor's own typing wins; treatments heard are offered as price-list suggestions. One use per visit counts against 200 a month (Clinic) or 600 (Clinic Pro).
- "Sign and send to reception" locks the notes (the database refuses changes), deletes the transcript and marks the appointment done. Reception sees the treatment, total, next visit and the doctor's desk note, never the notes.
- Needs `SARVAM_API_KEY` and `ANTHROPIC_API_KEY` (docs/VERCEL-ENV.md). Without them doctors type notes; everything else works.
- New table: visits (migration 20261213000000_clinic_visits.sql). Tests: tests/clinic-visits.test.ts.
- Decision to confirm: drafting notes sends text (no name or phone) to Anthropic in the USA. Keeping it all in India would mean using Sarvam's own language model instead; swap-in point is `src/lib/clinic/ai-notes.ts`.
- Not yet: amendments to signed notes (an addendum), prescriptions as a printable sheet, dental chart picture.

## Part C details

- "Take payment" on a doctor's handoff opens the bill with the visit's items; reception can change a price for that bill, add items and a discount. "New bill" works from any appointment or patient record.
- Receipts are numbered R-0001 per clinic. A bill is paid in parts by UPI, card, cash or other; the database refuses payments above what's due, and payments can't be edited.
- The receipt link (`radana.in/r/…`) is a random token, stored only as a hash; "Send receipt on WhatsApp" makes a fresh link (the old one stops working) and opens WhatsApp with the message, the link and the next visit.
- WhatsApp messages are sent by the desk from the clinic's own WhatsApp (wa.me links), so there is no Meta charge yet. The WhatsApp Business API (automatic reminders the day before) is a later step; the plan's 800 messages a month assume it.
- Only the owner cancels a bill, and only before any payment. Refunds are not in v1.
- Not yet: the clinic's GSTIN and a formal GST tax invoice (most dental treatment is exempt), printing a receipt on paper (the receipt page prints from the browser), UPI QR code.
- New tables: invoices, payments (migration 20261214000000_clinic_billing.sql). Tests: tests/clinic-billing.test.ts.

## Part D details

- Owners land on Overview after sign-in; reception on Today; doctors on My list.
- "Notes signed" shows visits done without signed notes, so the owner can chase missing notes.
- Recent activity reads the activity log, which never holds patient names (patient codes only); sign-ins are hidden from this list.
- WhatsApp use isn't counted yet: messages go from the clinic's own WhatsApp until the Business API is added.
- Tests: tests/clinic-owner.test.ts. No new tables.

## Part E details

- Ops → Build with AI → pick a clinic → write the brief → Build. Each answer from Claude (default `claude-sonnet-5-5`, `ANTHROPIC_BUILD_MODEL` to change) is a new version.
- The HTML is cleaned before it's stored: no scripts, frames, forms, inputs, event handlers, javascript: links, @import or outside images; CSS stays scoped under `.rc`. The clinic's real booking form is placed where the design marks `data-radana-booking`.
- Only the clinic's public website facts go to the AI (name, address, hours, doctors, treatments, FAQs, consented stories, photo addresses), never patient data.
- Publishing needs the standard site live first (it carries SEO and booking settings) and refuses advertising-rule words. The live custom design replaces the template on the home page; "Take down" brings the template back.
- New tables: custom_sites, custom_site_versions (migration 20261215000000_custom_sites.sql). Tests: tests/custom-sites.test.ts.
- Not yet: multi-page custom sites (one long page today), the clinic uploading photos from the review page, an invoice for the ₹15,000 from Radana.

## Part F1 details

- Plan numbers live in one place, `src/lib/plans.ts`; the homepage, onboarding and Ops read them from there.
- Onboarding now defaults to Clinic. The "Submit for review" button stays off until the terms box is ticked; the acceptance is stored on the clinic (version, time, onboarding email) and in the activity log.
- Clinics Ops adds directly: the owner sees a banner in Studio until they press "I accept". Not blocking yet; Ops can see who hasn't accepted.
- Terms version is `2026-12-10` (`src/lib/terms.ts`, matching `LEGAL_UPDATED`). When the lawyer's version is ready, change both and every owner is asked again.
- The homepage still calls the AI receptionist "Dantya" in other sections. The name has to change (a Bengaluru clinic is called Dantya Dental) once a new name is chosen.
- Migration 20261216000000_plans_v2_terms.sql. Tests: tests/plans-terms.test.ts.

## Part F2 details

- The demo is static sample data: nothing is saved and no login is needed. The last step goes to onboarding on the Clinic plan.
- The chatbot answers only from `src/lib/fact-sheet.ts` (prices come from plans.ts). Claude Haiku, 30 messages per visitor a day, last 12 turns kept. Without ANTHROPIC_API_KEY it answers the four quick questions from fixed text.
- Leads (clinic name, mobile, note, with consent) are saved in the database and listed in Ops → Leads. The email to Ops carries the clinic name only, since emails never carry phone numbers.
- Tests: tests/chat.test.ts.

## Open items

- Merge the earlier homepage pricing commit or replace it in part F (it never reached main).
- Legal review of privacy and terms must cover patient records and AI notes before the pilot clinic uses part B.
- ABDM is out of scope for v1.

## Hardening (after the 12 Dec production timeouts)

What happened: from 13:24 IST on 12 Dec, Supabase queries hit "statement timeout" and Vercel pages hung for 5 minutes before failing. Nothing was stuck by 13:49. Likely cause: the Supabase free plan running out of CPU / disk-IO budget.

What changed (PR "hardening"):
- Database calls give up fast: 10 s to connect, 15 s waiting for a free connection, 20 s per query. Studio and Ops pages stop at 30 s, not 300 s.
- Studio and Ops show a clear "This page didn't load" card with Try again (refetches from the server) instead of a blank page or "Application error".
- Ops → Settings → System check: database speed, all 24 tables and the terms columns, login roles, reading every table, stuck queries (>30 s), data store, every key.
- `/api/health` (public, no details: ok + ms, 503 when something required fails) for an uptime monitor.
- Test: the System check's table list must match every `create table` in the migrations, so a new table can't be forgotten.

Rule from now on: after every deploy and every SQL change, open Ops → Settings → Run check. All ticks before clinics use it.
- Follow-up (PR "clinic page check"): the System check also opens every live clinic's Studio pages for real, read-only, as its owner (overview, Today, requests, From doctors, patients, bills, team, chairs, prices) and names any page that fails, with its error. The error card no longer blames the database for every failure.
- Diagnosis on 12 Dec 14:52: Supabase CPU 3%, disk 15%, 7/60 connections, nothing stuck, no locks; Ops System check all green (database 10 ms). So the 13:24 outage was temporary and database-wide (login also timed out); the cause wasn't visible after it cleared. The query timeout (20 s) is verified to cancel the query on the server too.
- Root cause found 14 Dec (PR "pooler pipeline"): the System check showed dantavaida's owner overview timing out at 20 s while every other page and table read was fast, with 3 queries stuck on the database. The overview asks the database for ten things at once; postgres.js sends them down one connection together ("pipelining"), and Supabase's transaction pooler can lose the replies, so the queries hang. Local Postgres has no pooler, so tests never saw it. The owner's sign-in lands on the overview, which is why Studio looked dead on 12 Dec. Fix: `max_pipeline: 1` (one query at a time per connection; up to five connections still run side by side), guarded by a test. Stuck queries in the System check now show how long, their state and the start of the query.

## Test-run polish (14 Dec, from the first real click-through at dantavaida)

- Owner overview shows "Finish setting up" until done: chairs, prices above ₹0, reception/doctors added, everyone named, website published. Each item links to the right place.
- Bills take one-off items not on the price list (typed name and price, no GST), so an empty or incomplete price list never blocks billing. Visit and bill pages say when the price list is empty and link the owner to it.
- The owner can rename anyone in Team and settings (logins added from Ops had no name, so the overview showed email handles).
- Tests: tests/clinic-polish.test.ts.

## Pricing v3 and homepage v3 (14 Dec 2026)

- Plans (per clinic per month, before GST; database keys unchanged): **Basic** (`website`) ₹2,999: website, bookings, Google set-up, WhatsApp booking assistant (coming soon). **Pro** (`clinic`) ₹5,999: Basic + clinic software, 3 chairs, e-bills, review requests and monthly SEO report (coming soon); no AI notes. **Advanced** (`clinic_pro`) ₹9,999: Pro + no chair limit + 150 AI notes a month + AI receptionist 200 minutes, then ₹12 a minute (coming soon). Earlier plans keep their AI notes (core 200, ai 600).
- Why the caps: unlimited 24/7 AI calls at a busy clinic (~1,800 min) cost more than ₹13,000 a month. Margins with a 20% cost buffer: Basic 82%, Pro 81%, Advanced 64%, blended about 75%.
- Homepage rebuilt around the clinic system: light clinical look (teal), Plus Jakarta Sans headings, a real Today screen as the hero picture, four jobs, clickable demo, AI, privacy, websites, pricing, FAQ. Every unbuilt feature says "Coming soon". "Book a demo" opens WhatsApp when NEXT_PUBLIC_DEMO_WHATSAPP is set.
- The AI receptionist's old name (Dantya) is no longer used on the site.

## Brand v2 (14 Dec 2026)

- Logo: an R drawn from exactly 32 dots (one per adult tooth), one of them the gold AI sparkle, then "adana" in Plus Jakarta Sans ExtraBold, navy. Source of truth: `src/lib/brand/mark.ts`; component `Logo` / `RadanaMark` in `src/components/marketing/Brand.tsx`; app icon `src/app/icon.svg` (white dots on navy).
- Colours (tailwind tokens, so Studio, Ops and the website change together): navy #0F2A5C (sidebars, text), brand blue #1F5FCC (buttons, links), teal #0E9384 / deep #0B6F65 (accents, labels), gold #F2B33D (sparkle, "coming soon"), light grounds #F3F7FC and white. Dots run teal #12C2B0 to blue #1F6BE0.
- Homepage is light throughout: white and pale blue sections, no dark bands except the AI call demo card.
- Clinic websites keep their own template colours (Classic, Modern, Warm).
- Studio navigation (14 Dec): on Pro and Advanced the website editor opens inside the clinic sidebar (Overview, Today, Patients, Bills, Website, Team), so owners never lose the clinic screens. On Basic, the website editor shows a card explaining that walk-ins, the chair calendar, bills and doctor notes come with Pro, with a link to ask Radana.

## Demo mode and Studio clarity (14 Dec 2026)

- radana.in/demo: pick Reception, Doctor or Owner and enter the shared demo clinic ("Smile Care (demo)", Advanced plan) without a password. Created on first use; today's calendar (6 patients, one waiting) and one website request are added on the first visit each day. A dark bar on every screen says it is the demo and switches roles. Entry is limited to 40 per visitor per hour.
- The demo's logins belong only to the demo clinic, have no password and get no email. In the demo, adding, renaming, removing or re-inviting people and sending website changes for review are turned off (`src/lib/demo-guard.ts`). Code: `src/lib/demo-mode.ts`, `src/app/demo/`.
- Every Studio screen has a tips panel: where the screen sits in the patient's journey (Booking → On a chair → Doctor signs → Bill and pay → Owner sees it), what to do here, and what happens next. Always shown in the demo; real users can hide it per screen. The sign-in page explains which screen each role opens on.
- Homepage v4 (14 Dec): deep navy hero and closing band with a blue glow behind the product screen, white text, gradient 'one system.'; icons on the four job cards; 'Try the live demo' next to 'Book a demo'.
- Templates v2 (14 Dec): Premium (dark and gold), Specialist (doctor first, expertise, cases with consent note) and Multi-branch (branches with address, hours, phone and maps; booking form asks which clinic and sends it with the request). Branches are edited in Studio under Clinic details. Samples at /sites/demo-premium, -specialist, -multibranch; the homepage shows all six.

## Ops command centre and Radana AI (15 Dec 2026)

Modelled on the LaakJap admin: one screen that says how the business is doing, plus the actions to run it.

- **Command centre (`/ops`)**: MRR/ARR, paying clinics by plan, money collected, overdue, websites live, leads; 30-day bars (new clinics, leads, website booking requests, money collected); "Needs you" list (approvals, website changes, overdue/unpaid, quiet clinics, missing logins, unpublished sites, AI-note quota, care checklists, leads); per-clinic usage table (appointments 7d, billed 30d, web requests, AI notes, last active, subscription). Clinics list moved to `/ops/clinics`. Demo clinic is shown but never counted.
- **Billing (`/ops/billing` + clinic tab "Billing and usage")**: record UPI/bank/card/cash payments, free months (LaakJap's grant Pro), special price, setup fee, paid-until fix, WhatsApp reminder link. "Paid until" continues from the last paid day. Stored in `system_state` key `ops_billing`: no SQL.
- **Ask Radana AI (`/ops/assistant`)**: Claude with tools over Ops data. Reads freely (business summary, clinics, clinic details, billing, activity, leads). Every change (plan, suspend, approve, request changes, clinic details, website text and publish, logins, payments, free months, billing terms, leads, new clinic) comes back as a card; it runs only on Confirm, with a signed, single-use, 15-minute token, and is logged as "Ops (assistant)". No tool returns patient names, phones or notes, so none reach Anthropic. Code/design asks are saved as change requests. Needs `ANTHROPIC_API_KEY`; optional `ANTHROPIC_OPS_MODEL` (default claude-sonnet-5-5). 300 messages a day.
- **Morning digest**: the daily cron (moved to 07:30 IST) emails OPS_EMAIL the numbers and the to-do list, once a day. Clinic names and counts only.

## Owner access to reception and doctor screens (15 Dec 2026)

- Studio sidebar grouped as Owner / Reception / Doctor / Clinic set-up; "Today" is now "Reception desk", the owner's doctor link is "Doctors' lists".
- Owners see every doctor's list (All doctors, each doctor, Not assigned) and can open any visit; doctors still see only their own.
- Owner overview has three jump-in cards: Reception desk, Doctors' lists, Team logins.
- Ops can add reception and doctor logins (only when the clinic has the clinic software); the logins tab explains where each role lands; the command centre flags clinics with no reception login. Ask Radana AI can add these roles too.

## AI everywhere (16 Dec 2026)

- **Clinic AI in Studio (`/studio/ai`)**, owner and reception, Advanced plan: day schedule, free slots, website requests, money and dues, clinic summary (owner), patient by code, team. Proposes bookings, accepting requests, arrived / no-show / cancel, moves, closing requests; runs only on Confirm, as the confirming person (token bound to clinic and login, single use, 15 min). Patient names never reach the AI: names typed in a question become codes on our server; tools return codes only; codes in the reply become "Name (P-0012)" on our server. New patients are added at the Reception desk only. `ANTHROPIC_CLINIC_MODEL` (default claude-sonnet-5-5), 200 messages a clinic a day.
- **"Ask us" on clinic websites**: AI chat answering from the published site only (hours, address, doctors, treatments and listed prices, FAQs, branches), patient's language, no diagnosis, emergencies to a call or 108, ad-rule words blocked unless ruled out, opens the normal booking form (lands at reception). On live and sample sites, off in previews; the clinic or Ops can switch it off (`aiChat`). Without the API key it shows the booking form. 20 messages a visitor a day, 400 a clinic. Uses `ANTHROPIC_MODEL` (Haiku).
- Shared engine in `lib/ai/agent.ts`.

## Pilot basics (20 Dec 2026)

Every item is behind an on/off switch in Ops → Settings → "New features: on or off" (stored in system_state `features`; default on; off takes effect at once, no redeploy, logged). Whole-site rollback: Vercel → Deployments → Instant Rollback; code before this change is on branch `claude/backup-2026-12-20`.

- **Homepage v5** (`home_v5`): "Every enquiry answered, booked and followed up", four-step "How a patient moves" (WhatsApp confirmation sent by reception in one tap; automatic recalls marked Coming soon). Off → previous hero. Homepage revalidates every 5 min and on any switch change.
- **Prescriptions** (`prescriptions`): structured lines (medicine, dose, when, days, note) saved in visit notes (`notes.rx`), signed and locked with the visit; doctor's own templates and the clinic's past medicine names (system_state per clinic); allergy check against the patient's alert; doctor's name, qualifications and registration number; print page `/studio/rx/[visitId]` and WhatsApp text after signing. Doctors and owner only. Radana never suggests medicines or doses.
- **Patient import** (`patient_import`): owner; CSV from Excel or Google Sheets; column matching; dry-run check; batches of 200; skips existing (same name and phone) and repeats; row-level errors.
- **Printable bill** (`print_bill`): `/studio/bill/[id]/print`, inside Studio, so the patient's receipt link is untouched.
- **Error alerts**: unexpected server errors kept (last 50, scrubbed of emails, numbers and tokens), shown in Ops → Settings and the command centre, emailed at most every 30 minutes.
- **Enquiry funnel** (`funnel`): owner screen `/studio/enquiries`: website requests → booked → appointments → came → billed; sources; follow-up list (unbooked requests, no-shows not rebooked, next visits due and not booked). No treatment-plan ₹ yet.

No SQL for any of it.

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
| B | Doctor screen: in-chair view, AI notes (record with consent, Sarvam speech-to-text, Claude drafts notes by tooth, doctor signs), treatment done from the price list, plan ahead, next visit, "Send to reception" | Next |
| C | Billing: bill from the doctor's handoff, discounts, UPI / card / cash / split, part payments and dues, receipt page, WhatsApp receipt and reminder, book next visit | Planned |
| D | Owner dashboard: collected, dues, seen, no-shows, by doctor, where patients came from, plan usage (chairs, AI notes, WhatsApp) | Planned |
| E | Ops "Build with AI": chat-built custom websites, versions v1–v3 with a change counter, clinic review link, ad-rule check, publish | Planned |
| F | Pricing v2 on radana.in, onboarding and Ops; plan field with Clinic / Clinic Pro; terms accepted at sign-up; clickable demo; tooth chatbot | Planned |

## Part A details

- Ops switches Radana Clinic on per clinic (Ops → clinic → Plan → "Radana Clinic"). Until then clinic screens say it isn't on the plan.
- Sign-in lands each role on its own screen: reception and owner on Today, doctors on My list.
- Chair cap: 3 on Website/Clinic. Until plans v2 (part F), the Growth plan acts as Clinic Pro (no limit).
- New tables: chairs, price_items, patients, appointments, clinic_counters (migration 20261212000000_clinic_v1.sql). Row-level security on, no public access.
- Tests: tests/clinic-desk.test.ts, run on the memory store and on Postgres.

## Open items

- Merge the earlier homepage pricing commit or replace it in part F (it never reached main).
- Legal review of privacy and terms must cover patient records and AI notes before the pilot clinic uses part B.
- ABDM is out of scope for v1.

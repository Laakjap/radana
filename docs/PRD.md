# Radana v1: Product requirements (v3, 2026-12-09)

Status: **approved.** Approval note: user replied "Approved, with these answers and changes" on 2026-12-09, with changes to the tool module, care plan levels, comparison table, module list, retention (12 months) and deploy access, all applied below.
Nothing is set up on AALY until you're happy with AALY's answer on data region and DPA.

---

## 1. Problem & goals

Indian dental clinics lose patients to missed and after-hours calls, and most have no website or an outdated one. Radana gives each clinic a fast, trustworthy, SEO-ready website and a booking inbox, set up in minutes and reviewed by Radana before it goes live. Dantya, the AI front desk, is sold as a pilot add-on. Live calling is a later project.

Goals:
- A clinic goes from "interested" to a reviewed, live website without a developer.
- Nothing reaches the public without Ops approval. No misleading ad claims, no patient story without consent.
- A clinic sees only its own data. This is proven by tests, not assumed.
- Clinics hear about every booking request the moment it arrives.

## 2. Users & roles

| Role | Who | Can | Cannot |
|---|---|---|---|
| Ops | You (one account) | Everything: all clinics, review, approve, plans, modules, domains, edit any site, publish, take offline, suspend, all booking requests, activity log | n/a |
| Clinic (Studio) | Logins linked to one or more approved clinics (owner or staff) | Edit its own website draft, preview it, submit it for review, see and update its own booking requests | See or touch any other clinic. Publish on its own. Change its status, plan, care plan, modules, subdomain or domain |
| Prospect | A clinic owner onboarding | Fill in the onboarding chat or form, pick a plan and template, see a live preview, submit | Anything after submit until approved |
| Patient / visitor | The public | View published clinic sites and radana.in, send a booking request | Anything else |

## 3. Tenancy

One Radana workspace holds every clinic as a record. AALY's built-in walls separate *workspaces*, not clinics, so the clinic-to-clinic wall is **our own rule, enforced in two layers** (see §11 and BR-1 to BR-5):

1. **AALY backend gate:** clinic data can only be read or written by Radana's server account. A clinic's own login is refused on every kind of clinic data, so calling the backend directly or guessing IDs gets nothing.
2. **Vercel server scoping:** every Studio request runs through one function that takes the clinic **from the signed-in session, never from the request**. It checks that any record ID in the request belongs to that clinic before using it.

Where it lives (once built): `functions/guards/server_only.py` (AALY) and `web/lib/studio/clinic-scope.ts` (Vercel). Every Studio route must use `withClinic()`, and a build check fails if one doesn't.

Clinics can't sign themselves up for a login. Prospects submit onboarding, and approval creates the Studio login.

## 4. Features with acceptance criteria

### F1. Marketing site (radana.in)
Sections: hero for Dantya with a demo call transcript and a Kannada / Hindi / English toggle; what's inside (9 modules: **live in v1:** Clinic website, Studio (self-edit), Booking requests, SEO & care plans; **coming soon:** Reception desk, Doctor view, Patient payments, Owner dashboard (catalogue + CSV import), Dantya AI front desk); the problem; how Dantya works (urgent calls always go to staff); platform overview; 3 website templates linking to the 3 demo sites; comparison table (columns: Radana / Typical website agency / DIY website builder / WhatsApp + paper register; no competitor names); pricing (Core ₹1,999/mo, AI ₹3,999/mo, Dantya add-on marked "pilot"); FAQ; "Get your clinic online" call to action into onboarding.
Palette: ink #141821, paper #EFECE5, navy #33507A, gold #D9B871. Fraunces headings, Inter body.
- AC1: Given a visitor toggles to Kannada, the transcript switches language without a page reload, and the choice survives scrolling.
- AC2: The page is pre-rendered, so search engines get full HTML with title, description, Open Graph and Organization data.
- AC3: Lighthouse on mobile: Performance ≥ 90, Accessibility ≥ 95, SEO 100.

### F2. Clinic onboarding
A scripted chat (no AI) or a plain form, with the same fields: registered name, brand name, phone, email, area, Google Maps link. Then plan choice (Core / AI, with Dantya pilot interest as a tick box), template choice (Classic / Modern / Warm) and a live preview of their site, then submit.
- AC1: Given the brand name "Smile Care Dental", a free subdomain such as `smilecare.radana.in` is suggested and checked live as available.
- AC2: Given a taken or reserved subdomain, the next free variant is offered (area added, then a number).
- AC3: Given they switch template, the preview redraws with their name, area and phone within a second.
- AC4: Given they submit, they see "Submitted for review: we'll WhatsApp or email you within 1 working day" (assumed wording) and Ops is emailed.
- AC5: Given an invalid phone, email or maps link, the field explains what's wrong and submission is blocked.

### F3. Ops admin (/ops)
Sign-in: email, password and a 6-digit authenticator-app code.
- **Clinics list:** filters for onboarding, in review, changes requested, approved, rejected and suspended; search by clinic name; "Add clinic" (the same fields as onboarding, entered by you).
- **Review:** a pass/fail tick for each check (name, phone, email, area, maps link), with Approve / Request changes (note required) / Reject.
- **Approve:** creates the Studio login and shows a one-time Studio link with "Send on WhatsApp" (pre-filled message to the clinic phone) and "Copy". "Reissue link" kills any earlier unused link.
- **Clinic settings:** plan (Core / AI), care plan (None / Basic: hosting, SSL, edits on request / Growth: Basic + monthly SEO check and report), modules (website, tool shown as "coming soon", voice), subdomain, custom domain with a "DNS verified" tick, and "Add to Vercel" (optional, uses your Vercel token).
- **Website editor:** the same 8-step editor as Studio, plus an SEO keywords note (internal, never published).
- **Publish / take offline / version history:** the last 20 published versions, each with "Copy into draft".
- **Booking requests:** all clinics, filtered by clinic and status (new, contacted, booked, closed).
- **Activity log:** who did what, when, for each clinic and overall.
- **Suspend:** site offline, Studio blocked, data kept. "Reinstate" undoes it.
- **Websites overview:** every site with its template, address, care plan, live / not live, and draft check status (blocked / warnings / clean).
- **Care plan checklist:** for Growth clinics, a monthly checklist (SEO check done, report sent, plus notes) that Ops starts and ticks by hand. The overview flags Growth clinics with no checklist for the current month. Nothing is automated.
- **Erase a booking request:** wipes the patient's details at once, for a patient who asks.

Acceptance criteria:
- AC1: Given a clinic in review, when you click Approve, the Studio link appears with a WhatsApp button that opens `wa.me/91XXXXXXXXXX` with the link in the message.
- AC2: Given you reissue a link, the old link shows "This link has expired. Ask Radana for a new one."
- AC3: Given a draft with a blocking problem, Publish is disabled and the list of problems is shown.
- AC4: Given you take a site offline, its address shows a neutral "not available" page within 60 seconds.

### F4. Studio (clinic, after approval)
The first visit is through the Studio link: set a password, then sign in with email and password from then on ("Forgot password" works).
The 8-step editor:
1. **Brand:** template, colour, display name, headline, about, logo.
2. **Clinic details:** address, area, city, maps link, phone, WhatsApp, email, opening hours per day, Sunday rule (closed / by appointment / open with hours).
3. **Doctors:** name, qualifications, dental council registration number, role (specialist / consultant), bio, photo, video link (YouTube only, assumed).
4. **Services:** starter catalogue (about 20 common treatments) plus custom ones, with an optional "from ₹" price.
5. **Photos:** hero image and gallery (up to 12, assumed).
6. **Patient stories:** text, first name or initials, a consent checkbox. A story is never shown without consent.
7. **FAQs:** starter bank plus custom.
8. **Booking and SEO:** booking mode (request + WhatsApp / request a time / call only), SEO title and description with a live Google result preview.

Actions: Save draft, private preview link (noindex, can be shared with staff), Submit for review. Editing after submitting clears the submission. A "Booking requests" tab shows the clinic's own requests and lets them change the status.
- AC1: Given the clinic edits anything after submitting, the status returns to "draft" and Ops' review queue no longer shows it.
- AC2: Given a draft with warnings only, Submit works and the warnings are shown to both the clinic and Ops.
- AC3: Given the clinic opens the preview link signed out, the page shows the draft with a "Preview, not live" banner and a noindex tag.

### F5. Hosted clinic sites
- Served at `<slug>.radana.in`, at a verified custom domain, and at `radana.in/sites/<slug>` for testing (noindex, canonical points to the real address).
- Classic, Modern and Warm templates render the same structured content. Button text picks ink or white, whichever reads better on the clinic colour.
- Each site has schema.org Dentist data, title and description, canonical, Open Graph, sitemap.xml and robots.txt.
- Booking form by mode, saved to the clinic's inbox and limited per visitor.
- Three demo sites (one per template) with placeholder content, linked from the marketing page and noindex.
- Cached: published pages are served from Vercel's cache and refreshed when you publish, take a site offline or suspend.
- AC1: Given a published site, a page view makes no live backend call. After a publish, the new content shows within 60 seconds.
- AC2: Given request + WhatsApp mode, after submitting the form the patient gets a "Continue on WhatsApp" button with their request pre-filled.

### F6. Emails (the only automated messages)
- E1: New booking request → email to the clinic immediately (name, phone, preferred time, service, message, a link to Studio).
- E2: Onboarding submitted → email to Ops.
- E3: Studio submits website changes → email to Ops.
- Plus the Studio "forgot password" email, which the clinic triggers itself.

## 5. Screens

| Screen | Who | Main actions |
|---|---|---|
| radana.in home (all sections) | Public | Language toggle, view demos, start onboarding |
| Onboarding: chat / form, plan, template + preview, done | Prospect | Fill in, preview, submit |
| Clinic site (3 templates) + booking form + not-available page | Public | Book, WhatsApp, call |
| Studio: set password, sign in, forgot / reset password | Clinic | |
| Studio: overview (status, checks, Ops note), 8-step editor, preview, booking requests | Clinic | Edit, save, preview, submit, update request status |
| Ops: sign in + authenticator code | You | |
| Ops: clinics list, add clinic, clinic detail (review, settings, link, domain), editor, versions, booking requests, activity log, websites overview | You | Everything in F3 |

## 6. Business rules (these become the test plan)

**Clinic isolation and access**
- BR-1 A clinic login can read only its own clinic's site, draft, versions, checks and booking requests. Lists show only its own.
- BR-2 A clinic login can't edit, publish, submit for, or delete anything belonging to another clinic.
- BR-3 Swapping any ID in a Studio request for another clinic's ID gives "not found", exactly like an ID that doesn't exist.
- BR-4 A clinic login used directly against the backend (bypassing the website) is refused for every kind of clinic data, its own included.
- BR-5 A clinic login can't change its clinic's status, plan, care plan, modules, subdomain or custom domain.
- BR-6 Only the Ops account can open /ops. Sign-in needs the password **and** a valid authenticator code. Five wrong attempts lock sign-in for 15 minutes.
- BR-7 A suspended clinic's Studio login can't sign in. It sees "Your account is paused. Contact Radana."

**Onboarding and review**
- BR-8 Onboarding needs all six fields. Phone is a 10-digit Indian mobile number (+91 optional), email must be valid, and the maps link must be a Google Maps link.
- BR-9 Subdomains are lowercase letters, digits and single hyphens, 3–40 characters, and unique across all clinics.
- BR-10 Reserved words are never given out as subdomains: www, app, api, ops, studio, admin, mail, email, demo, sites, blog, help, support, status, docs, static, cdn, radana, dantya, test, staging, preview (the list is editable by Ops).
- BR-11 Submitting onboarding sets the clinic to "in review" and emails Ops.
- BR-12 Request changes needs a note, and the clinic sees that note.
- BR-13 Clinic status moves only along: onboarding → in review → approved / changes requested / rejected; changes requested → in review; approved ↔ suspended. Any other move is refused.
- BR-14 Approving creates the Studio login and a one-time link, valid 7 days and usable once (assumed).
- BR-15 Reissuing a link immediately invalidates every earlier unused link for that clinic.

**Domains**
- BR-16 A custom domain belongs to one clinic only.
- BR-17 A custom domain serves the site only while its "DNS verified" tick is on. Until then the subdomain is the canonical address.
- BR-18 Changing a subdomain is Ops-only. The old address stops working (assumed: no redirect in v1).

**Publishing**
- BR-19 Nothing is public until the clinic is approved and Ops has published a version.
- BR-20 Publishing is blocked when the phone is missing.
- BR-21 … when the address is missing.
- BR-22 … when there is no doctor.
- BR-23 … when any patient story lacks consent.
- BR-24 … when any public text contains (any case, whole word or phrase): best, painless, guaranteed, 100%, no.1 / no 1 / number one, cheapest, world class / world-class. The check names each place it found one.
- BR-25 Warnings that never block: a doctor without a registration number, fewer than 3 services, SEO title outside 30–60 characters, SEO description outside 70–160 characters.
- BR-26 Any edit after Submit puts the draft back to "draft" and clears the submission.
- BR-27 Each publish saves a version, and only the latest 20 are kept. "Copy into draft" replaces the draft only and never changes the live site.
- BR-28 Take offline and Suspend both show the "not available" page (noindex) and keep all data.
- BR-29 Published pages refresh from cache within 60 seconds of publish, take offline, suspend or reinstate.

**Content safety**
- BR-30 All text is cleaned on the server: no HTML, no scripts, and length limits per field.
- BR-31 Image links must be https. Uploaded images are JPEG, PNG or WebP, up to 5 MB.
- BR-32 Patient stories without consent are never rendered on any public page or in the sitemap, even if a site was published earlier.

**Booking requests**
- BR-33 Request modes collect name, phone, service (optional) and message (optional). "Request a time" adds a preferred date and time. "Call only" shows no form, just call and WhatsApp buttons.
- BR-34 Every request needs a ticked "I agree to be contacted by this clinic" box (DPDP consent).
- BR-35 Requests to offline, suspended, preview or demo sites are refused.
- BR-36 Each visitor can send at most 5 requests an hour per site and 20 a day overall. Beyond that they see "Too many requests, please call the clinic."
- BR-37 A new request emails the clinic immediately. *Amended 2026-12-09 (user):* the email says only "New booking request, open Studio to view", with the Studio link.
- BR-38 Request status moves new → contacted → booked → closed (also new → closed). The clinic and Ops can change it, and each change is logged.

**Emails and logging**
- BR-39 Ops is emailed when onboarding is submitted and when a clinic submits website changes. No other automated messages are sent.
- BR-40 The activity log records who and when for every status change, review decision, link issue or reissue, plan, module or domain change, publish, take offline, suspend and reinstate. Log entries can't be edited.

**SEO**
- BR-41 A published site has: Dentist JSON-LD (name, address, phone, geo from the maps link where available, opening hours), title, description, canonical, Open Graph, sitemap.xml and robots.txt allowing indexing.
- BR-42 Preview, demo and `/sites/<slug>` pages are noindex and left out of every sitemap.
- BR-43 Button text contrast on the clinic colour is at least 4.5:1.

## 7. Data the app keeps

Clinics (registered name, brand name, phone, email, area, maps link, status, review checks, Ops note, plan, care plan, modules, subdomain, custom domain, DNS verified). Sites (template, draft content, published content, submitted flag, live / offline). Site versions (the last 20). Doctors, services, stories, FAQs, photos (inside the site content). Booking requests (clinic, patient name, phone, preferred time, service, message, consent, status, received at; kept 12 months). Care plan checklists (clinic, month, items, notes). Studio links (stored hashed, with expiry and used-at). Activity log. Rate-limit counters. Reserved subdomain list.

**Personal data:** patient name and phone (booking requests), clinic staff contact details, doctors' names and registration numbers. No health records.

## 8. Integrations & secrets needed

| Service | Why | What you provide | Where you enter it |
|---|---|---|---|
| AALY | Backend: data, logins, files, server rules, emails | An AALY account (done) | n/a |
| Vercel | Hosts radana.in, wildcard `*.radana.in`, custom domains, cache | A Vercel account and project; radana.in's DNS on Vercel (wildcards need it); a Vercel API token for "Add to Vercel" | Vercel → Project → Settings → Environment Variables |
| GitHub | Where the code lives; Vercel deploys from it | A repo I can push to | Attached to this session |
| Email | Sends E1–E3 | A reply-to address your team reads (e.g. support@radana.in). Sender name "Radana" | I set it |
| Authenticator app | Ops 2-step sign-in | Google Authenticator or similar on your phone | Scanned once at first Ops sign-in |

Secrets never pass through chat: you enter them in the AALY console or Vercel settings, and I give click-by-click steps.

## 9. Out of scope (v1)

Live Dantya calling. Clinic calendar or appointment slots. Payments and billing (plans, care plans and modules are labels only). Any feature behind the "tool" module (Phase 3). Reminders and any message beyond E1–E3. Invite flow for clinic logins (Ops adds them). Patient health records. Redirects from old subdomains. Self-serve custom domain setup by clinics. Analytics dashboards. Languages other than English on clinic sites (assumed: tell me if Kannada/Hindi clinic sites are wanted).

## 10. Limitations & workarounds

- **Data region:** not documented by AALY. We've asked AALY about the region, the DPA, sub-processors and deletion. *This blocks setup.*
- **Export:** there's no one-click export. A script I provide pulls everything through the API. We've asked AALY about deleted records.
- **No two-step sign-in in AALY:** Ops 2-step sign-in is built on the Vercel side (Ops has no backend login at all; Vercel acts for Ops). Studio logins are password-only. Ops password recovery is a manual reset of a Vercel setting.
- **Clinic isolation is our own rule**, not a built-in wall. It's enforced in two layers and every rule is tested (BR-1 to BR-5).
- **Email volume:** AALY's own sender allows 100 emails an hour for the whole Radana workspace and 50 a day to any one address. That's fine for the pilot. Move to your own email provider (SMTP on radana.in) before about 50 active clinics.
- **No timers:** no reminders, link-expiry emails or nightly jobs.
- **No live updates:** inboxes refresh every 30 seconds and on every action.
- **Image links from storage expire quickly:** public images are served through Vercel's image proxy and cached.
- **Search** matches the start of words only ("smil" finds "Smile Care"; "care" also works; typos don't).
- **A login email can't be changed:** a new Studio login is created and the old one closed.
- **Kannada and Hindi demo transcripts** need a native speaker to check them before launch.

## 11. Hard-to-change decisions

1. **One Radana workspace, clinics as records, isolation by our own two-layer rule.** Moving to a separate space per clinic later means migrating all data.
2. **What can be searched and filtered:** clinic status, name, area, plan, care plan, live/not live; booking status, clinic, date. Adding more later needs a migration.
3. **Subdomain format and reserved list.** Changing the format later breaks live addresses.
4. **radana.in DNS on Vercel**, which wildcard subdomains require.
5. **Ops login on Vercel, not AALY.** This gives you 2-step sign-in. The cost is that Ops can't use AALY's password reset.

## 12. Answers to the open questions (2026-12-09)

1. Tool module and care plan are labels in v1. Tool shows "coming soon". Care plan is None / Basic / Growth, and Growth gets a manual monthly checklist in Ops.
2. Comparison table: generic columns only (see F1). The ad-wording rules apply to radana.in too (BR-47).
3. Module list: as in F1.
4. Retention: 12 months. See BR-44 to BR-46.
5. Deploy: you create a private GitHub repo "radana" and connect it to Vercel. I push code to it.

## 13. Rules added at approval

- BR-44 A booking request is erased 12 months after it was received: the patient's name, phone, message and preferred time are wiped, then the request is removed. A daily scheduled job on Vercel runs this, because AALY can't run timers.
- BR-45 The daily clean-up only runs when called with the secret key Vercel holds. Any other caller is refused. Running it twice in a day changes nothing the second time. Ops sees when it last ran, and a warning if that was more than 48 hours ago.
- BR-46 Ops can erase a single booking request at once (for a patient's request). The result is the same as BR-44, and the activity log records it without the patient's details.
- BR-47 radana.in's own text passes the same ad-wording check as clinic sites (BR-24). This is checked when the site is built.
- BR-48 Only Growth clinics get a monthly checklist. One checklist per clinic per month.
- BR-49 The tool module switch changes only its label: no screens or features sit behind it in v1.
- BR-50 Patient details never appear in the activity log, and are never stored with the notification emails sent to clinics. *Amended 2026-12-09 (user):* no email contains patient details at all. Ops emails carry the clinic name and the action only.

## 14. Rules added with the architecture approval (2026-12-09)

User: "Approved: 1, 4, 5. Changes on 2 and 3, plus three notes." These rules come from that message. Where they conflict, BR-61 replaces BR-7 and BR-14's "creates the Studio login" now means BR-63.

- BR-51 One login can belong to several clinics. After sign-in it picks a clinic, which is skipped when it has only one. It can switch clinic without signing in again.
- BR-52 A clinic can have several logins (role owner or staff). In v1 both roles can do the same things (assumed).
- BR-53 A login that belongs to clinics A and B can't reach clinic C by any Studio route, and swapping IDs gives "not found".
- BR-54 Removing a login from a clinic cuts its access to that clinic on its very next request, even mid-session. Its other clinics keep working.
- BR-55 Only Ops adds or removes clinic logins in v1. There's no invite flow.
- BR-56 Login emails are stored lowercase. "Dr.Rao@X.com" and "dr.rao@x.com" are the same login.
- BR-57 A subdomain can't start or end with a hyphen, or contain two hyphens in a row.
- BR-58 A subdomain released by a clinic (changed or removed) can't be given to anyone for 6 months.
- BR-59 Five failed Studio sign-ins lock that login for 15 minutes.
- BR-60 A password-reset link is valid for 1 hour and works once. Asking for a new one kills the old one.
- BR-61 A suspended clinic can't be opened from any login. That login's other clinics still work.
- BR-62 A Studio session ends 12 hours after sign-in. An Ops session ends after 8 hours. After that, the person must sign in again.
- BR-63 Approving a clinic adds its email as an owner login: a new login gets the 7-day setup link, and an existing login simply gains the clinic.

## 15. Rules added with the search-list approval (2026-12-09)

- BR-64 A booking request's created date is set only by our server when it arrives. A date sent in the request is ignored, and nobody can change it afterwards.
- BR-65 Ops can find and erase every booking request from one patient phone number across all clinics. Numbers are matched after normalising to +91XXXXXXXXXX, so "98450 12345", "+91 9845012345" and "09845012345" are the same patient.
- BR-66 Every activity log entry records who did it: Ops, a named Studio login, the system, or the public.
- BR-67 A care checklist is open or done. It's overdue when it's open and its month has passed, and Ops can filter for overdue checklists.


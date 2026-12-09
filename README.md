# Radana

The clinic platform behind radana.in: the marketing website, clinic onboarding, Ops admin (yours), Studio (each clinic's website admin) and hosted clinic websites on `clinic.radana.in` or the clinic's own domain.

Built on top of the earlier Cusp onboarding prototype. Its chat/form onboarding, preview and manual review are kept and extended.

## What's in this build

| Area | Path | What it does |
| --- | --- | --- |
| Radana website | `/` | Marketing site: Dantya demo with a language toggle, what's inside, the problem, Dantya, the platform, templates, comparison, pricing, FAQ |
| Onboarding | `/onboard` | Chat or form, plan choice, template choice, live preview of the clinic's site, submit for review. Picks a free subdomain automatically |
| Ops admin | `/ops` | Password sign-in. Clinics list and filters, add a clinic yourself, review checks, approve / request changes / reject, Studio link (with WhatsApp share), plan, care plan, modules, subdomain and custom domain, website editor with SEO, publish, take offline, version history and restore, booking requests, activity log, suspend |
| Websites overview | `/ops/websites` | Every hosted site: template, address, care plan, live status, draft checks |
| Studio | `/studio/<private token>` | The clinic's own editor: 8 steps (brand, details, team, services, photos and video, stories, FAQs, booking and SEO), save draft, private preview, submit for review, booking requests |
| Clinic sites | `<slug>.radana.in`, custom domains, or `/sites/<slug>` | Classic, Modern and Warm templates, Dentist schema (JSON-LD), title, description, canonical, Open Graph, sitemap.xml, robots.txt, booking form (request + WhatsApp, request a time, or call only) |
| Samples | `/sites/demo-classic`, `/sites/demo-modern`, `/sites/demo-warm` | Placeholder demo sites, not indexed |

### Safety rails built in
- Nothing goes live without Ops: clinics need approval, and websites are only published from Ops.
- Publishing is blocked by checks: missing phone, address or doctor; patient stories without consent; and risky advertising words ("best", "painless", "guaranteed", "100%" and similar). The word list is a starting point, not legal advice. Have it reviewed against current Dental Council advertising rules.
- Saved content is cleaned on the server: length limits, https-only image links, stories only shown with consent.
- Studio and preview links are long random tokens. Ops can reissue them if one leaks.
- Ops is protected twice: by middleware, and again inside every action. Sign-in attempts are rate-limited.
- The booking form is rate-limited per IP.

## Run it locally

```bash
npm install
cp .env.example .env.local   # set OPS_PASSWORD at least
npm run dev
```

Then open:
- http://localhost:3000 for the Radana site
- http://localhost:3000/onboard to onboard a test clinic
- http://localhost:3000/ops to approve and publish it (use your OPS_PASSWORD)
- http://localhost:3000/sites/<slug> to see the live site

Locally, data is saved to `data/radana-dev.json`. Delete the file to start fresh.

## Deploy (Vercel + Supabase)

1. **Supabase.** Create a project in the **Mumbai (ap-south-1)** region. Open the SQL editor and run `supabase/schema.sql`. Copy the project URL and the **service role** key (Settings → API).
2. **GitHub.** Push this folder to a private repo in your account.
3. **Vercel.** Import the repo and add these environment variables (see `.env.example`):
   - `OPS_PASSWORD`: a long password only you know
   - `OPS_SESSION_SECRET`: a random 32+ character string
   - `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`
   - `NEXT_PUBLIC_ROOT_DOMAIN=radana.in`
4. **Domains** (Vercel → Project → Domains). Add:
   - `radana.in` and `www.radana.in` for the main site
   - `*.radana.in` for clinic subdomains. This needs the domain's nameservers pointed at Vercel; Vercel shows the exact steps.
5. **Clinic custom domains.** In Ops, enter the domain on the clinic's "Plan and domain" tab:
   - If `VERCEL_API_TOKEN` and `VERCEL_PROJECT_ID` are set, Radana adds the domain to Vercel for you.
   - Otherwise, add it in the Vercel dashboard yourself.
   - Either way, the clinic then adds the DNS record Vercel shows. Tick "DNS verified" once it's green.
6. **Point radana.co at radana.in** with a redirect in Vercel.

> Without Supabase variables the app uses the local JSON file, which **does not work on Vercel** (its filesystem is read-only). Set Supabase before going live.

## Not built yet (next phases)

- **Photo uploads.** Studio takes https image links for now. Next step: Supabase Storage upload.
- **Email or WhatsApp sending.** Studio links are shared from Ops with a WhatsApp button. Automated email or WhatsApp (Meta Cloud API) comes later.
- **Clinic tool** (calendar, consults, payments, logins per role): Phase 3. Website "live slots" booking depends on it.
- **Dantya voice** (Sarvam or Bolna, call forwarding, call log): Phase 4. Only switch on "Call us, answered 24/7" for a clinic once Dantya is live for it.
- **Care-plan reporting** (Search Console, uptime, monthly report): Phase 5.
- **Privacy and Terms pages** for radana.in: write them, ideally with a lawyer (DPDP), before taking real patient data.
- **Ops users.** There is one Ops password today. Move to Supabase Auth with named users when someone else needs access.

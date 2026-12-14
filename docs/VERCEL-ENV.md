# Vercel Production settings

Where: Vercel → your Radana project → **Settings → Environment Variables**. For each one:
1. Click **Add**.
2. Enter the name and value.
3. Under **Environments**, tick **Production** only.
4. Tick **Sensitive** for every row marked *Secret* below. A sensitive value can't be viewed again once saved, only replaced.
5. Click **Save**.

After adding or changing anything, go to **Deployments → ⋯ on the latest → Redeploy**. Settings only take effect on a new deployment.

Never paste a secret into a chat, an email or a document.

## Required

| Name | What it is | Where you get it | Secret? |
|---|---|---|---|
| `DATABASE_URL` | Connection to the live database (Supabase, Mumbai) | Already added | **Secret** |
| `STORE_BACKEND` | Which storage to use. Value: `supabase` | Type it | No |
| `SESSION_SECRET` | Signs sign-in cookies for Studio and Ops. Changing it signs everyone out | Mac Terminal: `openssl rand -hex 32` (see below) | **Secret** |
| `IP_HASH_SALT` | Makes the hashed visitor IPs (used for spam limits) impossible to reverse. Production refuses to run without it | Mac Terminal: `openssl rand -hex 32` | **Secret** |
| `CRON_SECRET` | Lets only Vercel's nightly job run the clean-up that deletes old booking requests. Vercel sends it automatically | Mac Terminal: `openssl rand -hex 32` | **Secret** |
| `OPS_EMAIL` | Your Ops sign-in email, which also receives the Ops emails | The Ops credentials script (below) | No |
| `OPS_PASSWORD_HASH` | One-way hash of your Ops password (not the password itself) | The Ops credentials script | **Secret** |
| `OPS_TOTP_SECRET` | The key behind your authenticator app's 6-digit codes | The Ops credentials script | **Secret** |
| `NEXT_PUBLIC_ROOT_DOMAIN` | Main domain. Clinic sites live on `<name>.radana.in`. Value: `radana.in` | Type it | No (public; built into the pages) |
| `APP_ORIGIN` | The app's own address, used in links in emails. Value: `https://radana.in` | Type it | No |

## Email (ZeptoMail)
Until these are set, emails are skipped. Clinics still see every request in Studio. The setup steps are in `supabase/README.md` §4.

| Name | What it is | Where you get it | Secret? |
|---|---|---|---|
| `SMTP_HOST` | ZeptoMail's mail server | ZeptoMail → Mail Agents → `radana-live` → SMTP (India: `smtp.zeptomail.in`) | No |
| `SMTP_PORT` | `465` | Same page | No |
| `SMTP_USER` | SMTP username | Same page (usually `emailapikey`) | No |
| `SMTP_PASS` | SMTP password ("Send Mail token") | Same page | **Secret** |
| `EMAIL_FROM` | Sender. Value: `Radana <noreply@radana.in>` | Type it (must be on the verified domain) | No |

## Optional
| Name | What it is | Where you get it | Secret? |
|---|---|---|---|
| `VERCEL_API_TOKEN` | Lets Ops connect a clinic's own domain to Vercel in one click. Without the three `VERCEL_` values, you add domains in the Vercel dashboard yourself | Vercel → avatar → Account Settings → Tokens → Create. Scope it to your team and give it an expiry date | **Secret** |
| `VERCEL_PROJECT_ID` | Which project to add domains to | Vercel → project → Settings → General → Project ID | No |
| `VERCEL_TEAM_ID` | Your Vercel team (only if the project belongs to a team) | Vercel → Team Settings → General → Team ID | No |

## Don't add these to Production
- `AALY_API_BASE`, `AALY_SERVER_KEY`: AALY is for testing only. Production runs only on Supabase.
- `RADANA_LIVE`, `APP_HOSTS`, `DATABASE_POOL_MAX`: not needed.
- `VERCEL_ENV` and `NODE_ENV` are set by Vercel itself.

## Making the three random secrets on your Mac
1. Press **⌘ Space**, type **Terminal**, and press **Return**.
2. Type `openssl rand -hex 32` and press **Return**. It prints 64 random characters.
3. Copy them into Vercel as `SESSION_SECRET`.
4. Run the same command again for `IP_HASH_SALT`, and once more for `CRON_SECRET`. Use a new value each time.
5. Press **⌘ K** to clear the window, then close Terminal.

## Ops sign-in values (no Node or repo needed beforehand)
This takes about 10 minutes. Everything runs on your Mac and nothing is sent anywhere.

**1. Install Node.js** (one time)
1. In Safari, go to **nodejs.org** and download the **LTS** version for macOS (a `.pkg` file).
2. Open the file from Downloads and click through the installer (Continue → Agree → Install). It asks for your Mac password.
3. Check it worked: open Terminal (⌘ Space → Terminal) and type `node -v`, then Return. It should print a version such as `v22…` or higher.

**2. Download the script**
1. Sign in to GitHub and open **github.com/Laakjap/radana**.
2. Switch the branch to `claude/radana-v1` (or `main` after you merge).
3. Click the green **Code** button → **Download ZIP**. Safari unzips it into **Downloads** as a folder called `radana-…`.

**3. Run it**
1. In Terminal, type `cd ` (with a space after it).
2. In Finder, open the downloaded `radana-…` folder, then `scripts`. Drag the **`ops-credentials`** folder into the Terminal window, and press **Return**.
3. Type `npm ci` and press **Return**. This installs the script's three small libraries into that folder. It takes about a minute; warnings are fine.
4. Type `node index.mjs` and press **Return**, then answer the questions:
   - **Ops email:** the address you'll sign in with.
   - **New Ops password:** at least 14 characters, typed twice. Nothing shows as you type; that's on purpose.
5. Your phone: open your authenticator app (Google Authenticator, Microsoft Authenticator or 1Password), add an account and scan the QR code in Terminal. If it won't scan, choose "enter a setup key" and type the key printed under the QR code.
6. Copy `OPS_EMAIL`, `OPS_PASSWORD_HASH` and `OPS_TOTP_SECRET` into Vercel (Production). Tick **Sensitive** for the last two.

**4. Finish**
1. Redeploy. Then go to **https://radana.in/ops** and sign in with the email, the password and a code from the app.
2. In Terminal, press **⌘ K** to clear the window, then close it. You can delete the downloaded folder and zip; nothing secret is saved in them.
3. Keep the password in your password manager.

To change the password later, run step 3 again and replace all three values in Vercel. Your app needs the new QR code too: delete the old "Radana Ops" entry.

## Photo uploads (Vercel Blob)
Until this is set, clinics can still paste image links; the Upload buttons say uploads aren't switched on.

1. Vercel → **Storage** (left menu) → **Create** → **Blob**.
2. Name it `radana-photos`. If it offers a region, pick **Mumbai (bom1)**.
3. **Connect** it to the `radana` project, **Production** only.
4. Vercel adds `BLOB_READ_WRITE_TOKEN` to the project's settings by itself. Don't copy it anywhere else.
5. Redeploy.

| Name | What it is | Where you get it | Secret? |
|---|---|---|---|
| `BLOB_READ_WRITE_TOKEN` | Lets the app save clinic photos | Added automatically in step 3 | **Secret** |

Photos are public website images (logo, clinic, team, gallery). Never upload patient photos or X-rays here.

## Write with AI (Anthropic)
Adds "Write with AI" / "Improve with AI" buttons to the headline, About, doctor bios, service lines and Google title/description, in Studio and Ops. Until the key is set, the buttons say AI writing isn't switched on.

1. Go to **console.anthropic.com**, sign in, add a payment method (Settings → Billing). Set a monthly spend limit, e.g. $10.
2. **API keys → Create key**, name it `radana-prod`, copy it.
3. Vercel → radana → Settings → Environment Variables → add `ANTHROPIC_API_KEY`, **Secret**, **Production** only. Redeploy.

| Name | What it is | Where you get it | Secret? |
|---|---|---|---|
| `ANTHROPIC_API_KEY` | Lets the app draft website text | console.anthropic.com → API keys | **Secret** |
| `ANTHROPIC_MODEL` | Optional. Which model to use (default `claude-haiku-5-5`) | Type it | No |

Only the clinic's public website details are sent (name, area, doctors' names and qualifications, services, hours, and the text being improved). Never patient data. Each clinic can use it 40 times a day.

## AI notes for doctors (Sarvam + Anthropic)
The doctor's visit screen can record the consultation (only after the patient agrees) and draft the visit notes. It needs both keys; until then the screen says AI notes aren't switched on and doctors type notes as normal.

1. Go to **dashboard.sarvam.ai**, sign in, add credits, and create an API key named `radana-prod`.
2. Vercel → radana → Settings → Environment Variables → add `SARVAM_API_KEY`, **Secret**, **Production** only.
3. `ANTHROPIC_API_KEY` from the section above must also be set. Redeploy.

| Name | What it is | Where you get it | Secret? |
|---|---|---|---|
| `SARVAM_API_KEY` | Turns consult audio into English text (Sarvam, India) | dashboard.sarvam.ai → API keys | **Secret** |
| `SARVAM_STT_MODEL` | Optional. Speech model (default `saaras:v4`) | Type it | No |
| `ANTHROPIC_NOTES_MODEL` | Optional. Model that writes the notes (default: `ANTHROPIC_MODEL`, else `claude-haiku-5-5`) | Type it | No |

What is sent: the audio, in pieces of 25 seconds, to Sarvam (India), which returns text; the audio is not stored by Radana. The text, the visit reason and the patient's medical alerts go to Anthropic (USA) to draft the notes; the patient's name and phone are never sent. The transcript is deleted when the doctor signs. Limits: 200 AI-drafted visits a month on Clinic, 600 on Clinic Pro.

## Check after deploying
1. **radana.in** loads, and the footer links open Privacy and Terms.
2. **radana.in/ops**: sign in works.
3. **Email:** start a sign-up at **radana.in/onboard** with your own details and submit it. Ops should get "…: onboarding submitted". Then reject that clinic in Ops. Don't send test booking requests to a real clinic's site.
4. **The next morning:** Ops → Settings shows the nightly clean-up ran.

## NEXT_PUBLIC_DEMO_WHATSAPP (optional, homepage)

The WhatsApp number that "Book a demo" opens, digits with country code, e.g. `919800000000`. Not secret (it is shown to visitors), so it can be a plain Production variable. Without it, "Book a demo" opens an email to hello@radana.in. Redeploy after adding it.

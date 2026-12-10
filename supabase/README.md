# Supabase setup (live clinics, Mumbai)

You do every step here yourself. The database password and connection string never go into a chat or into git.

## 1. Create the project
1. Go to supabase.com, open **New project**, and pick your organization. Use the **Pro** plan for live data: it adds daily backups and no auto-pause.
2. Name it `radana-live`. **Region: South Asia (Mumbai), ap-south-1.** You can't change the region later.
3. Click **Generate a password**, save it in your password manager, then click **Create**.
4. Under **Organization → Legal documents**, sign the **DPA**.

## 2. Create the tables
1. Open **SQL Editor → New query**.
2. Paste in all of `supabase/migrations/20261209000000_radana.sql` and click **Run**. It creates the `radana` schema with every table, unique rule, index and guard, and it locks the schema away from the public API.
3. Check it under **Table Editor → schema "radana"**. You should see 14 tables.

(Alternatively, if you use the Supabase CLI: `supabase link`, then `supabase db push`.)

## 3. Connect Vercel
1. In Supabase, click **Connect** at the top and copy the **Transaction pooler** string (port 6543). Put your password in place of `[YOUR-PASSWORD]`.
2. In Vercel, go to **Project → Settings → Environment Variables** and add `DATABASE_URL` for **Production only**.
3. Also for Production, add:
   - `STORE_BACKEND` = `supabase`
   - the five email settings from section 4
4. Leave the AALY keys out of Production. The app refuses to start in Production on anything but Supabase.
5. Redeploy.

## 4. Email: Zoho ZeptoMail (India data centre)
Radana sends four kinds of email: a new booking request (to the clinic), a password link (to a Studio login), and two "submitted for review" notices (to Ops). **None of them contains patient details.** The clinic email only says "New booking request, open Studio to view", with the Studio link.

I couldn't open ZeptoMail's help pages from my workspace, so copy every value below from the ZeptoMail console, not from this page. The steps follow ZeptoMail's usual setup.

**a. Create the account in India**
1. Sign up at **zeptomail.zoho.in**. The `.in` address puts the account in the India data centre; check the footer or account settings say India before going on.
2. Open the account's legal or compliance page and accept the **DPA**.

**b. Add radana.in as a sending domain**
1. In ZeptoMail, go to **Mail Agents**. A Mail Agent is a group of settings for one app. Create one called `radana-live`.
2. Under that agent, open **Domains → Add domain** and enter `radana.in`.
3. ZeptoMail shows the DNS records to add. Expect:
   - **DKIM:** a `TXT` record with a name like `<selector>._domainkey` and a long `k=rsa; p=…` value.
   - **Bounce address:** a `CNAME` with a name like `bounce-zem` (or similar), pointing at a ZeptoMail host ending `.zeptomail.in`. This also covers SPF for the bounce address, so ZeptoMail usually needs no change to radana.in's own SPF.
   - If it does ask for SPF: radana.in can have **only one** SPF record. Add ZeptoMail's `include:` inside the existing one rather than creating a second.
4. Add each record in **Vercel → Domains → radana.in → DNS Records**. Copy the name and value exactly; Vercel adds `.radana.in` to the name itself.
5. Back in ZeptoMail, click **Verify** next to each record. DNS can take from a few minutes to a few hours.
6. Recommended: add **DMARC** if radana.in doesn't have it yet.
   - Type `TXT`, name `_dmarc`, value `v=DMARC1; p=none; rua=mailto:<an inbox you read>`.
   - Move to `p=quarantine` once reports show all mail passing.

**c. Get the SMTP password**
1. In the `radana-live` agent, open **SMTP**. ZeptoMail shows the host, ports and username, plus a password (a "Send Mail token").
2. Copy the password straight into Vercel (next step). Don't save it anywhere else.

**d. Add the settings in Vercel** (Project → Settings → Environment Variables, Production)

| Name | Value |
|---|---|
| `SMTP_HOST` | the host ZeptoMail shows (for India: `smtp.zeptomail.in`) |
| `SMTP_PORT` | `465` (SSL) or `587` (TLS), as shown |
| `SMTP_USER` | the username shown (usually `emailapikey`) |
| `SMTP_PASS` | the SMTP password from step c |
| `EMAIL_FROM` | `Radana <noreply@radana.in>` (must be on the verified domain) |

Redeploy after saving.

**e. Before going live**
- New ZeptoMail accounts may need a short review, or have a starting limit, before production sending. Follow any prompt in the console.
- Send a test from the console to your own inbox, then check that the message headers show **DKIM pass** and **DMARC pass**.

If email isn't set up, Radana still works. Emails are recorded as "skipped" and clinics still see every request in Studio.

## 5. Check it works
1. Open radana.in/onboard and start a sign-up. A new row appears in `radana.clinics`, and only the key's hash is stored.
2. Submit the sign-up. Ops gets "<clinic>: onboarding submitted". In Supabase, `radana.email_log` shows the email with status `sent`. If it shows `failed`, the `error` column says why.
3. In Ops, the **Settings** page shows when the daily clean-up last ran. It runs every night at 02:30 IST.

## Good to know
- **Backups.** Erasure is a real delete, but Supabase's daily backups keep the old copy for about 7 days (longer if you turn on point-in-time recovery). The privacy notice says so (`docs/PRIVACY-NOTICE-POINTS.md`). If you turn on point-in-time recovery, update that wording.
- **Never run the tests against this project.** They drop the schema, and the test runner refuses Supabase addresses.
- **Schema changes** come as new files in `supabase/migrations/` and go through a pull request. Run each new file the same way as step 2.

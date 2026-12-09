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
   - `SMTP_URL` and `EMAIL_FROM` from your email provider (see below)
4. Leave the AALY keys out of Production. The app refuses to start in Production on anything but Supabase.
5. Redeploy.

## 4. Email (SMTP)
Pick a provider with an India region and a DPA. **Amazon SES in ap-south-1 (Mumbai)** is the simplest fit:
1. Verify `radana.in` in SES, then add the DKIM records in Vercel DNS.
2. Request production access.
3. Create SMTP credentials.
4. Set `SMTP_URL` to `smtps://USER:PASS@email-smtp.ap-south-1.amazonaws.com:465` and `EMAIL_FROM` to `Radana <hello@radana.in>`.

## 5. Check it works
1. Open radana.in/onboard and start a sign-up. A new row appears in `radana.clinics`, and only the key's hash is stored.
2. In Ops, the **Settings** page shows when the daily clean-up last ran. It runs every night at 02:30 IST.

## Good to know
- **Backups.** Erasure is a real delete, but Supabase's daily backups keep the old copy for 7 days (longer if you turn on point-in-time recovery). Mention this in the privacy notice.
- **Never run the tests against this project.** They drop the schema, and the test runner refuses Supabase addresses.
- **Schema changes** come as new files in `supabase/migrations/` and go through a pull request. Run each new file the same way as step 2.

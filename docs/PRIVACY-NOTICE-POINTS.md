# Privacy notice: facts to include (draft for legal review)

These are the facts about how Radana handles personal data, as built. Use them in the radana.in privacy notice and in the patient-facing note on clinic booking forms. They aren't legal wording: have a lawyer review them against the DPDP Act 2023 before you take real patient data.

## What patients give us
- Booking requests: name, phone number and, if they choose to add them, the reason for the visit, a preferred time and a message. They tick a consent box before sending.
- No health records, payments or ID documents.

## Why, and who sees it
- To pass the request to the clinic the patient chose. Only that clinic's Studio logins and Radana's operations team can see it.
- Emails never contain patient details. The clinic gets "New booking request, open Studio to view", with a link, and must sign in to see the request.

## Where it's kept
- In India. The database is Supabase, in the AWS Mumbai region (ap-south-1). The app runs on Vercel in Mumbai, and emails are sent by Zoho ZeptoMail from its India data centre.
- Sub-processors: Supabase (database), Vercel (hosting), Zoho ZeptoMail (email delivery). Each is under a data processing agreement.

## How long
- Booking requests are deleted automatically 12 months after they arrive.
- A patient can ask the clinic, or Radana, to delete their requests sooner. Radana can find and delete every request from one phone number across all clinics.
- **Backups:** deleted data is removed from the live database at once, but stays in our encrypted daily backups for about 7 days until those backups expire. It isn't used or restored in that time, except to recover from a system failure.
  - *Internal note, not for the notice:* after any restore, re-delete what was erased since that backup. The daily clean-up re-deletes anything past 12 months by itself. Requests erased one by one are listed in the activity log by request number ("Erased booking request …"), so they can be deleted again from that list.
  - Turning on Supabase point-in-time recovery lengthens this window to its retention period. Update this line if you do.

## What we don't do
- No selling or sharing of patient data, and no marketing to patients.
- Patient details never appear in our activity log or in stored email records.
- Visitor IP addresses are kept only as one-way hashes, for spam limits.
- No analytics or tracking cookies. Fonts are served from radana.in itself, not from Google. Images or maps a clinic adds to its site may load from other services.

## Contact
- Add: a contact for privacy requests (and a Grievance Officer if required), how quickly you respond, and the patient's right to complain to the Data Protection Board of India.

## AI writing help (added Dec 2026)
- Clinics can ask an AI to draft or polish their website text. The clinic's public website details (clinic name, area, doctors' names and qualifications, services, hours and the text being edited) are sent to Anthropic, PBC (USA) to produce the draft. No patient data is ever sent. Anthropic's commercial terms say API inputs aren't used to train its models. The clinic reviews every draft, and Radana reviews the site before it goes live.

## Radana Clinic (patient records) — for the lawyer
- Clinics using Radana Clinic keep patient records with us: name, mobile, age, gender, medical alerts, appointments, visit notes, teeth, treatment done and planned. The clinic is the data fiduciary; Radana processes on its instructions. Data is stored in India (Supabase, Mumbai).
- Access is by role: reception sees appointments, contact details, medical alerts and treatment for billing, never visit notes; doctors and the owner see notes. Every opening of a patient record is logged.
- AI notes (optional, per visit): only after the patient agrees, the consultation audio is sent in short pieces to Sarvam AI (India) for speech-to-text; Radana doesn't store the audio. The resulting text, the visit reason and medical alerts (no name or phone) are sent to Anthropic, PBC (USA) to draft notes. This is a transfer of health data outside India: the clinic's notice to patients must say so, and the patient may refuse (the doctor then types notes). The transcript is deleted when the doctor signs the notes. Signed notes can't be changed.
- Open question for the lawyer: wording of the patient's consent to recording, and whether the clinic needs written (rather than verbal) consent.


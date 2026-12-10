import type { Metadata } from "next";
import { LegalPage, ToFill } from "@/components/legal/LegalPage";

// Built from docs/PRIVACY-NOTICE-POINTS.md. Keep the two in step:
// tests/legal.test.ts checks the facts below are still stated.
export const metadata: Metadata = {
  title: "Privacy notice (draft) | Radana",
  robots: { index: false, follow: true }, // not indexed while it is a draft
};

export default function Privacy() {
  return (
    <LegalPage title="Privacy notice">
      <p>
        This notice explains how Radana (<ToFill>registered company name and address</ToFill>) handles personal data on radana.in, on
        clinic websites built with Radana, and in Radana Studio. It is written for India&apos;s Digital Personal Data Protection Act, 2023.
      </p>

      <h2>Who is responsible</h2>
      <ul>
        <li>
          <strong>Booking requests:</strong> when you ask a clinic for an appointment on its website, that clinic decides how your details
          are used. Radana stores and delivers the request for the clinic, on the clinic&apos;s behalf.
        </li>
        <li>
          <strong>Clinics and their staff, and visitors to radana.in:</strong> Radana is responsible for this data.
        </li>
      </ul>

      <h2>What patients give us</h2>
      <ul>
        <li>Your name and mobile number.</li>
        <li>If you choose to add them: the reason for your visit, a preferred time and a message.</li>
        <li>Your agreement that the clinic may contact you on that number about your visit. You tick this box before sending.</li>
      </ul>
      <p>We don&apos;t ask for health records, payments or ID documents. Please don&apos;t put medical details in the message.</p>
      <p>If you are under 18, please ask a parent or guardian to send the request for you.</p>

      <h2>Why, and who sees it</h2>
      <ul>
        <li>Only to pass your request to the clinic you chose, so it can contact you about your visit.</li>
        <li>Only that clinic&apos;s signed-in staff and Radana&apos;s operations team can see it.</li>
        <li>
          Emails never contain your details. The clinic is emailed &quot;New booking request, open Studio to view&quot; and must sign in
          to see the request.
        </li>
      </ul>

      <h2>Clinic staff and Studio logins</h2>
      <ul>
        <li>The clinic details given at sign-up, such as names, phone, email, address and map link, and the website content the clinic writes.</li>
        <li>For each Studio login: email, name and a one-way hash of the password (never the password itself).</li>
        <li>A record of who changed what and when, kept for security. It never contains patients&apos; details.</li>
      </ul>

      <h2>Visitors, cookies and fonts</h2>
      <ul>
        <li>We don&apos;t use analytics, advertising or tracking cookies.</li>
        <li>The only cookies keep clinic staff and Radana&apos;s team signed in to Studio and Ops. Patients and visitors get none.</li>
        <li>To limit spam, we keep a one-way hash of a visitor&apos;s IP address for a short time, never the address itself.</li>
        <li>
          Pages load their typefaces from Google Fonts, so your browser contacts Google&apos;s servers, which may be outside India, and
          Google sees your IP address. Images or maps a clinic adds to its website may also load from other services.
        </li>
      </ul>

      <h2>Where it&apos;s kept</h2>
      <ul>
        <li>In India. The database is Supabase, in the AWS Mumbai region (ap-south-1). The app runs on Vercel in Mumbai.</li>
        <li>Emails are sent by Zoho ZeptoMail from its India data centre.</li>
        <li>
          Service providers that process data for us: Supabase (database), Vercel (hosting) and Zoho ZeptoMail (email delivery). Each is
          under a data processing agreement.
        </li>
      </ul>

      <h2>How long we keep it</h2>
      <ul>
        <li>Booking requests are deleted automatically 12 months after they arrive.</li>
        <li>
          You can ask the clinic, or Radana, to delete your requests sooner. Radana can find and delete every request made from one phone
          number, across all clinics.
        </li>
        <li>
          <strong>Backups:</strong> deleted data is removed from the live database at once. It stays in encrypted daily backups for about 7
          days, until those backups expire. It isn&apos;t used or restored in that time, except to recover from a system failure.
        </li>
        <li>Clinic and Studio login data is kept while the clinic uses Radana, and for <ToFill>period</ToFill> after it leaves.</li>
      </ul>

      <h2>What we don&apos;t do</h2>
      <ul>
        <li>We don&apos;t sell or share patient data, and we don&apos;t market to patients.</li>
        <li>Patient details never appear in our activity record or in stored email records.</li>
      </ul>

      <h2>Your rights</h2>
      <p>
        You can ask to see, correct or delete your personal data, and to withdraw your agreement to be contacted. Write to{" "}
        <a href="mailto:hello@radana.in">hello@radana.in</a> or contact the clinic directly. We reply within <ToFill>number</ToFill> days.
      </p>
      <p>
        Grievance Officer: <ToFill>name, email and address</ToFill>. If you&apos;re not satisfied with our answer, you can complain to the
        Data Protection Board of India.
      </p>

      <h2>Changes</h2>
      <p>If this notice changes, we&apos;ll update the date at the top of this page.</p>
    </LegalPage>
  );
}

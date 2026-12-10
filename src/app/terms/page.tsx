import type { Metadata } from "next";
import { LegalPage, ToFill } from "@/components/legal/LegalPage";

export const metadata: Metadata = {
  title: "Terms (draft) | Radana",
  robots: { index: false, follow: true }, // not indexed while it is a draft
};

export default function Terms() {
  return (
    <LegalPage title="Terms of use">
      <p>
        These terms cover radana.in, clinic websites built with Radana, and Radana Studio. They are between you and Radana{" "}
        (<ToFill>registered company name and address</ToFill>). Our <a href="/privacy">privacy notice</a> explains how we handle personal
        data.
      </p>

      <h2>For patients using a clinic&apos;s website</h2>
      <ul>
        <li>
          A booking request asks the clinic to contact you. It is not a confirmed appointment until the clinic confirms it with you.
        </li>
        <li>
          <strong>Not for emergencies.</strong> For severe pain, swelling, bleeding or injury, call the clinic or go to the nearest
          hospital.
        </li>
        <li>
          The clinic is responsible for your care and for what its website says about its doctors and treatments. Radana doesn&apos;t give
          medical advice.
        </li>
        <li>Please give your own correct details, and don&apos;t send requests on someone else&apos;s behalf without their agreement.</li>
      </ul>

      <h2>For clinics</h2>
      <ul>
        <li>
          Radana provides a clinic website, a booking request inbox and Radana Studio, on the plan the clinic chooses. Prices are on
          radana.in. Billing, renewal and cancellation: <ToFill>billing, renewal and cancellation terms</ToFill>.
        </li>
        <li>
          Radana reviews each website and each change before it goes live. It may ask for changes or decline content that is inaccurate,
          misleading or against advertising rules for dental practice.
        </li>
        <li>
          The clinic is responsible for its content being true and lawful. That includes doctors&apos; qualifications and registration
          numbers, prices and offers, and having each patient&apos;s permission before showing their story.
        </li>
        <li>
          Patient data from booking requests belongs to the clinic. The clinic uses it only to contact patients about their visits, and
          answers patients&apos; requests to see or delete their data. Radana stores and delivers it on the clinic&apos;s behalf, as the
          privacy notice describes.
        </li>
        <li>
          Each Studio login is for one person. Keep your password private and tell us at once if you think someone else has used it.
        </li>
        <li>
          Radana may suspend a website or login that breaks these terms or puts patients or the service at risk. Radana will tell the clinic
          why, except where the law does not allow it.
        </li>
      </ul>

      <h2>Fair use</h2>
      <ul>
        <li>No spam, automated requests, attempts to get into other accounts, or attempts to disrupt the service.</li>
        <li>Booking forms have limits on how many requests can be sent, to protect clinics from spam.</li>
      </ul>

      <h2>Availability and liability</h2>
      <ul>
        <li>We work to keep Radana running at all times, but we can&apos;t promise it will never be interrupted.</li>
        <li>
          Limits of liability: <ToFill>limitation of liability</ToFill>.
        </li>
      </ul>

      <h2>Law and disputes</h2>
      <p>
        These terms are governed by the laws of India. Disputes go to the courts of <ToFill>city</ToFill>.
      </p>

      <h2>Changes and contact</h2>
      <p>
        If these terms change, we&apos;ll update the date at the top of this page and tell clinics by email. Questions:{" "}
        <a href="mailto:hello@radana.in">hello@radana.in</a>.
      </p>
    </LegalPage>
  );
}

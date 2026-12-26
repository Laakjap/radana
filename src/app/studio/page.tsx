import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { MiniHeader } from "@/components/marketing/Brand";
import { STUDIO_COOKIE, openStudio } from "@/lib/auth/session";
import { isDemoTenant } from "@/lib/demo-guard";
import SignIn from "./SignIn";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false }, title: "Radana Studio" };

export default async function StudioHome() {
  const s = await openStudio(cookies().get(STUDIO_COOKIE)?.value);
  // Someone who tried the demo and then taps Sign in wants their own clinic, not the demo again.
  const inDemo = !!s?.tenantId && (await isDemoTenant(s.tenantId));
  if (s && !inDemo) redirect(s.tenantId ? "/studio/home" : "/studio/choose");
  return (
    <main className="min-h-screen bg-paper">
      <MiniHeader />
      <div className="mx-auto flex max-w-lg flex-col items-center gap-5 px-6 py-16 text-center">
        <h1 className="font-serif text-3xl">Radana Studio</h1>
        <p className="leading-relaxed text-body">Your clinic&apos;s front desk, patients and website, in one place. Sign in with the email Radana set up for you.</p>
        <SignIn />
        <p className="text-sm text-muted">New here? Use the setup link we sent you on WhatsApp after your clinic was approved.</p>
        <div className="mt-2 w-full rounded-2xl border border-line bg-white p-5 text-left text-sm">
          <strong className="block pb-2 text-ink">One sign-in for everyone at the clinic</strong>
          <ul className="flex flex-col gap-1.5 text-body">
            <li><strong className="text-ink">Owner</strong> opens on Overview: money, patients and the team.</li>
            <li><strong className="text-ink">Reception</strong> opens on Today: the calendar, walk-ins and bills.</li>
            <li><strong className="text-ink">Doctor</strong> opens on My list today: patients and visit notes.</li>
          </ul>
          <p className="pt-3 text-muted">Each person uses their own email. The owner adds reception and doctors in Team and settings.</p>
        </div>
        <a href="/demo" className="text-sm font-semibold">Just looking? Try the demo clinic →</a>
      </div>
    </main>
  );
}

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { MiniHeader } from "@/components/marketing/Brand";
import { STUDIO_COOKIE, openStudio } from "@/lib/auth/session";
import SignIn from "./SignIn";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false }, title: "Radana Studio" };

export default async function StudioHome() {
  const s = await openStudio(cookies().get(STUDIO_COOKIE)?.value);
  if (s) redirect(s.tenantId ? "/studio/home" : "/studio/choose");
  return (
    <main className="min-h-screen bg-paper">
      <MiniHeader />
      <div className="mx-auto flex max-w-lg flex-col items-center gap-5 px-6 py-16 text-center">
        <h1 className="font-serif text-3xl">Radana Studio</h1>
        <p className="leading-relaxed text-body">Your clinic&apos;s front desk, patients and website, in one place. Sign in with the email Radana set up for you.</p>
        <SignIn />
        <p className="text-sm text-muted">New here? Use the setup link we sent you on WhatsApp after your clinic was approved.</p>
      </div>
    </main>
  );
}

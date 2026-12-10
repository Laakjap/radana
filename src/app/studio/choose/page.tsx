import { loginPage } from "@/lib/auth/page-scope";
import { myClinics } from "@/lib/studio";
import { MiniHeader } from "@/components/marketing/Brand";
import Picker from "./Picker";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false }, title: "Choose a clinic · Radana Studio" };

// BR-51: pick a clinic. Only the login's own memberships are listed.
export default async function Choose() {
  const { login } = await loginPage();
  const clinics = await myClinics(login.id);
  return (
    <main className="min-h-screen bg-paper">
      <MiniHeader right={<form action="/api/studio/logout" method="post"><button className="text-sm">Sign out</button></form>} />
      <div className="mx-auto flex max-w-lg flex-col items-center gap-5 px-6 py-16 text-center">
        <h1 className="font-serif text-3xl">Choose a clinic</h1>
        {clinics.length === 0 ? <p className="text-body">This login isn&apos;t linked to an approved clinic yet. Contact Radana.</p> : <Picker clinics={clinics} />}
      </div>
    </main>
  );
}

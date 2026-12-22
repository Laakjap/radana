import Link from "next/link";
import { Logo } from "@/components/marketing/Brand";
import { DANTYA } from "@/lib/dantya/config";
import { featureOn } from "@/lib/features";

export const metadata = { title: "Try Radana: the demo clinic" };

const ROLES = [
  { role: "reception", who: "Reception", lead: "Run the front desk", points: ["See today’s calendar, one column per chair", "Add a walk-in or a phone booking", "Put a website request on the calendar", "Take payment and send the receipt on WhatsApp"] },
  { role: "doctor", who: "Doctor", lead: "See your patients", points: ["Your patients for today, in order", "Write visit notes by tooth, or record with AI", "Pick what you did from the price list", "Sign and send it to reception"] },
  { role: "owner", who: "Owner", lead: "Watch the clinic", points: ["Money collected and still due", "Patients seen and no-shows, by doctor", "Where patients came from", "Chairs, prices and team in one place"] },
] as const;

const JOURNEY = ["Patient books", "Reception puts them on a chair", "Doctor sees and signs", "Reception bills", "Owner sees it"];

export const dynamic = "force-dynamic";

export default async function DemoPage({ searchParams }: { searchParams: { busy?: string } }) {
  const dantya = await featureOn("dantya_demo");
  return (
    <main className="min-h-screen bg-paper">
      <header className="border-b border-line-soft bg-white">
        <div className="mx-auto flex max-w-[1100px] items-center justify-between px-6 py-4"><Logo size={28} /><Link href="/" className="text-sm font-semibold">Back to radana.in</Link></div>
      </header>
      <section className="mx-auto flex max-w-[1100px] flex-col gap-8 px-6 py-14">
        <div className="flex max-w-[720px] flex-col gap-3">
          <span className="text-[13px] font-bold uppercase tracking-[0.12em] text-teal-deep">Live demo</span>
          <h1 className="font-serif text-4xl leading-tight sm:text-5xl">Try Radana as a real clinic does.</h1>
          <p className="text-lg leading-relaxed text-body">This is Smile Care, a sample clinic with today’s patients already booked. Pick who you want to be. Tips on every screen show what to fill and what happens next. Switch roles any time from the bar at the top.</p>
        </div>
        {searchParams.busy && <p role="alert" className="rounded-xl bg-gold-tint p-3 text-sm text-gold-text">Lots of demos from here this hour. Try again in a few minutes.</p>}
        <ol className="flex flex-wrap items-center gap-2 text-sm text-body" aria-label="How a patient moves through Radana">
          {JOURNEY.map((j, i) => <li key={j} className="flex items-center gap-2"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-navy text-xs font-bold text-white">{i + 1}</span>{j}{i < JOURNEY.length - 1 && <span aria-hidden className="text-muted">→</span>}</li>)}
        </ol>
        <div className="grid gap-5 md:grid-cols-3">
          {ROLES.map((r) => (
            <div key={r.role} className="flex flex-col gap-4 rounded-2xl border border-line bg-white p-6">
              <div><h2 className="font-serif text-2xl">{r.who}</h2><p className="text-sm font-semibold text-teal-deep">{r.lead}</p></div>
              <ul className="flex flex-col gap-2 text-[15px] text-body">{r.points.map((p) => <li key={p} className="flex gap-2"><span className="text-teal">✓</span>{p}</li>)}</ul>
              <a href={`/demo/enter?role=${r.role}`} className="btn-primary mt-auto py-3 text-base no-underline">Enter as {r.who.toLowerCase()}</a>
            </div>
          ))}
        </div>
        {dantya && (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-white p-6">
            <div><h2 className="font-serif text-2xl">Talk to {DANTYA.name}</h2><p className="text-[15px] text-body">Our AI receptionist. Book a visit by voice, then see it on reception&apos;s calendar.</p></div>
            <a href="/demo/dantya" className="btn-primary py-3 text-base no-underline">Start talking</a>
          </div>
        )}
        <p className="text-sm text-muted">Sample data only. Anything you change here is shared with other people trying the demo, and today’s calendar is refreshed every day.</p>
      </section>
    </main>
  );
}

import Link from "next/link";
import { PLANS, inr, AI_RECEPTIONIST, CUSTOM_WEBSITE_INR, SETUP_FEE_INR } from "@/lib/plans";
import DantyaDemo from "@/components/marketing/DantyaDemo";
import DemoTour from "@/components/marketing/DemoTour";
import ToothChat from "@/components/marketing/ToothChat";
import { Wordmark } from "@/components/marketing/Brand";

// PRD F1: 4 modules live in v1, 5 coming soon.
const INSIDE = [
  ["01", "Clinic website", "LIVE", "live", "Three templates, a free radana.in address or your own domain, with Google-ready pages and a booking form."],
  ["02", "Studio", "LIVE", "live", "Edit your own site: doctors, services, photos, patient stories and FAQs. Radana checks every change before it goes live."],
  ["03", "Booking requests", "LIVE", "live", "Patients request a visit from your site; you get an email at once and track each request from new to booked."],
  ["04", "SEO and care plans", "LIVE", "live", "Search-ready pages and a sitemap, plus optional care plans where we keep the site updated and check SEO monthly."],
  ["05", "Reception desk", "COMING SOON", "soon", "Check-in queue, chair calendar, walk-ins, reschedules and no-shows."],
  ["06", "Doctor view", "COMING SOON", "soon", "Waiting list, consult notes, investigations and treatment plans."],
  ["07", "Patient payments", "COMING SOON", "soon", "Bills from agreed treatment, partial payments by UPI, card or cash, and receipts."],
  ["08", "Owner dashboard", "COMING SOON", "soon", "Revenue, doctors and no-shows, your treatment catalogue, and patient import from Excel or CSV."],
  ["09", "Dantya AI front desk", "COMING SOON", "soon", "Answers missed and after-hours calls and hands urgent ones to your staff. Now in a pilot with a few clinics."],
] as const;

const TAG: Record<string, string> = {
  live: "bg-navy-tint text-navy-deep",
  soon: "bg-line-soft text-[#3F454B]",
  pat: "bg-gold-tint text-gold-text",
  rec: "bg-navy-tint text-navy-deep",
  own: "bg-plum-tint text-plum-text",
  all: "bg-line-soft text-[#3F454B]",
};

const FEATURES = [
  ["Chair calendar", "Every chair, every doctor, with where each booking came from."],
  ["Check-in queue", "Walk-ins added in seconds; doctors call in the next patient."],
  ["Treatment plans", "Built from your own catalog, with what the patient agreed to."],
  ["Partial payments", "UPI, card or cash, balances tracked, receipts on WhatsApp."],
  ["AI visit notes", "Drafts the consult notes as you talk. You approve every word."],
  ["Reminders and recalls", "WhatsApp nudges for the next session and six-month check-ups."],
  ["Bring your old records", "Import patients from Excel or a CSV in one step."],
  ["Owner dashboard", "Revenue, doctors, no-shows and every message sent."],
];

// Columns: WhatsApp + paper register / DIY website builder / Typical website agency / Radana. No competitor names.
const COMPARE = [
  ["Clinic website", "No", "You build it", "Yes, one-off project", "Yes, ready in days"],
  ["Edits after launch", "-", "You do them", "Paid per change", "Yourself in Studio, or on a care plan"],
  ["Checked by a person before going live", "-", "No", "Sometimes", "Every change"],
  ["Booking requests from the site", "-", "With add-ons", "Varies", "Built in, emailed to you at once"],
  ["Search-ready pages for dentists", "-", "Generic", "Varies", "Dentist markup, sitemap, local pages"],
  ["Monthly SEO check and report", "No", "No", "Extra cost", "On Clinic Pro"],
];

const PRICE_CARDS: { plan: "website" | "clinic" | "clinic_pro"; points: string[] }[] = [
  { plan: "website", points: ["Your clinic website on yourname.radana.in", "Booking requests to your phone and Studio", "Google set-up and Write with AI", "Edit it yourself any time"] },
  { plan: "clinic", points: ["Everything in Website", "Reception, doctor and owner logins", "Calendar by chair, patients, walk-ins", "Doctor notes with AI (200 a month)", "Bills, part payments, WhatsApp receipts", "Up to 3 chairs"] },
  { plan: "clinic_pro", points: ["Everything in Clinic", "No limit on chairs", "600 AI notes a month", "Your own domain and a monthly SEO report", "Priority support"] },
];

const FAQS = [
  ["Do I need a new phone number?", "No. Calls forward to Dantya only when your team does not pick up or the clinic is closed."],
  ["Will patients know they are talking to AI?", "Yes. Every call starts by saying it is an AI assistant and that the call is recorded."],
  ["What if it is an emergency?", "Urgent calls such as swelling, bleeding or injury are transferred to your staff number straight away, with a summary."],
  ["Can I bring my existing patient records?", "Yes. Upload an Excel or CSV file and match the columns. We help with the first import."],
  ["Who looks after my website and Google listing?", "You can edit it yourself in Studio, or add a care plan and we keep it updated, fix SEO issues and send you a monthly report."],
  ["Who owns the patient data?", "Your clinic does. Radana processes it on your behalf and you can export everything at any time."],
];

function Eyebrow({ children, light = false }: { children: React.ReactNode; light?: boolean }) {
  return <span className={`text-[13px] font-bold tracking-[0.1em] ${light ? "text-gold-light" : "text-plum"}`}>{children}</span>;
}

export default function Home() {
  return (
    <main className="bg-paper text-[#181B1F]">
      {/* Hero */}
      <div className="bg-ink-deep text-[#E9EAEA]">
        <header className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-4 px-6 py-5 sm:px-8">
          <Wordmark dark />
          <nav className="flex flex-wrap gap-6 text-[15px]">
            {[["#inside", "What's inside"], ["#demo", "See how it works"], ["#websites", "Websites"], ["#pricing", "Pricing"], ["#faq", "FAQ"]].map(([h, l]) => (
              <a key={h} href={h} className="text-[#E9EAEA] no-underline hover:text-gold-light">{l}</a>
            ))}
          </nav>
          <div className="flex gap-2.5">
            <Link href="/studio" className="rounded-full border border-[#3A4250] px-4 py-2.5 text-sm font-semibold text-[#E9EAEA] no-underline">Clinic sign in</Link>
            <Link href="/onboard" className="rounded-full bg-gold-light px-4.5 px-5 py-2.5 text-sm font-semibold text-ink-deep no-underline">Start onboarding</Link>
          </div>
        </header>

        <section className="mx-auto flex max-w-[1240px] flex-wrap items-center gap-14 px-6 pb-24 pt-14 sm:px-8">
          <div className="flex min-w-0 flex-[1_1_500px] flex-col gap-5">
            <span className="self-start rounded-full border border-[#3A4250] px-3.5 py-1.5 text-[13px] font-semibold text-gold-light">For dental clinics in India</span>
            <h1 className="font-serif text-5xl font-medium leading-[1.02] tracking-tight sm:text-[68px]">
              A website that brings
              <br />
              <span className="text-gold-light">patients to your chair.</span>
            </h1>
            <p className="max-w-[560px] text-lg leading-relaxed text-mist">
              Radana builds your clinic&apos;s website, gets it ready for Google, and sends every booking request straight to you and your team.
              Update your doctors, photos and treatments yourself, from your phone. A real person checks every change before it goes live.
              Coming next: Dantya, an AI receptionist that answers calls in Kannada, Hindi and English.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link href="/onboard" className="rounded-full bg-gold-light px-6 py-4 font-semibold text-ink-deep no-underline">Get your clinic website</Link>
              <a href="/sites/demo-classic" target="_blank" rel="noopener" className="rounded-full border border-[#3A4250] px-6 py-4 font-semibold text-[#E9EAEA] no-underline">See an example site</a>
            </div>
            <div className="flex flex-wrap gap-5 pt-1 text-sm text-[#8C929A]">
              <span>Free yourclinic.radana.in address</span>
              <span>Live in days</span>
              <span>Checked by a person</span>
            </div>
          </div>
          <div className="flex min-w-0 flex-[1_1_460px] flex-col gap-2">
            <span className="self-start rounded-full bg-[#2A3140] px-3 py-1 text-xs font-semibold text-gold-light">Coming next · Dantya AI receptionist, in pilot</span>
            <DantyaDemo />
          </div>
        </section>
      </div>

      <section className="border-b border-line bg-paper-soft">
        <div className="mx-auto flex max-w-[1240px] flex-wrap justify-between gap-3.5 px-6 py-5 text-[15px] text-body sm:px-8">
          <span className="font-semibold text-[#181B1F]">Dantya (in pilot) understands:</span>
          {["Kannada", "Hindi", "English", "Tamil", "Telugu", "and mixed in one sentence"].map((l) => <span key={l}>{l}</span>)}
        </div>
      </section>

      {/* What Radana is */}
      <section id="inside" className="mx-auto flex max-w-[1240px] flex-col gap-9 px-6 pb-6 pt-24 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-10">
          <div className="flex max-w-[720px] flex-col gap-3">
            <Eyebrow>WHAT RADANA IS</Eyebrow>
            <h2 className="font-serif text-4xl leading-tight tracking-tight sm:text-[46px]">Start with a website that books patients. Grow into the whole clinic.</h2>
            <p className="text-[17px] leading-relaxed text-body">
              Live today: your clinic website, booking requests, and a Studio where you edit it yourself. Coming next: clinic software for
              reception, doctors and the owner, and an AI receptionist for missed calls. Everything shares one login, so nothing is typed twice.
            </p>
          </div>
          <div className="flex max-w-[420px] flex-wrap gap-2 text-sm font-semibold">
            {["Solo dentists", "2 to 5 chair clinics", "New clinics", "Implant and specialty centres"].map((x) => (
              <span key={x} className="rounded-full border border-line bg-white px-3.5 py-2">{x}</span>
            ))}
          </div>
        </div>
        <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(270px,1fr))]">
          {INSIDE.map(([n, t, who, tag, d]) => (
            <div key={n} className="card flex flex-col gap-2.5 p-5">
              <div className="flex items-center justify-between gap-2.5">
                <span className="text-[15px] font-semibold text-gold">{n}</span>
                <span className={`pill ${TAG[tag]}`}>{who}</span>
              </div>
              <h3 className="font-serif text-[21px] font-medium">{t}</h3>
              <p className="text-sm leading-relaxed text-body">{d}</p>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap justify-between gap-4 rounded-2xl bg-ink px-6 py-5 text-[15px] text-mist">
          <span><strong className="text-[#E9EAEA]">Behind the scenes:</strong> every clinic is reviewed by a person before it goes live, and a real person answers your support calls.</span>
          <span className="font-semibold text-gold-light">Your data stays yours. Export it any time.</span>
        </div>
      </section>

      {/* Problem */}
      <section className="mx-auto flex max-w-[1240px] flex-col gap-8 px-6 pb-10 pt-24 sm:px-8">
        <div className="flex max-w-[760px] flex-col gap-3">
          <Eyebrow>THE PROBLEM</Eyebrow>
          <h2 className="font-serif text-4xl leading-tight tracking-tight sm:text-[46px]">Patients call. Clinics are busy. Bookings slip away.</h2>
        </div>
        <div className="grid gap-5 [grid-template-columns:repeat(auto-fit,minmax(280px,1fr))]">
          {[
            ["01", "The phone rings during a procedure", "The doctor is in the middle of a root canal and reception is billing. The caller hangs up and books the clinic down the road."],
            ["02", "Tooth pain doesn't keep clinic hours", "Night and Sunday calls go unanswered. By morning, nobody remembers who called or why."],
            ["03", "The register, the chat and the memory", "Appointments in a book, plans on paper, follow-ups in someone's WhatsApp. Nothing connects."],
          ].map(([n, h, p]) => (
            <div key={n} className="card flex flex-col gap-3 p-7">
              <span className="text-[40px] font-semibold tracking-tight text-gold">{n}</span>
              <h3 className="font-serif text-[23px] font-medium">{h}</h3>
              <p className="text-[15px] leading-relaxed text-body">{p}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Dantya */}
      <section id="dantya" className="mx-auto flex max-w-[1240px] flex-col gap-8 px-6 pb-24 pt-12 sm:px-8">
        <div className="flex max-w-[780px] flex-col gap-3">
          <Eyebrow>DANTYA · AI FRONT DESK</Eyebrow>
          <h2 className="font-serif text-4xl leading-tight tracking-tight sm:text-[46px]">A receptionist that never misses a call, and knows when to hand over.</h2>
        </div>
        <div className="grid overflow-hidden rounded-2xl border border-line bg-white [grid-template-columns:repeat(auto-fit,minmax(240px,1fr))]">
          {[
            ["STEP 1", "A patient calls your number", "If reception doesn't pick up in 20 seconds, or the clinic is closed, Dantya answers."],
            ["STEP 2", "It talks the way they do", "It says it's an AI assistant, listens in their language and understands what they need."],
            ["STEP 3", "It books the real slot", "It checks your live calendar, books the slot, and sends a WhatsApp confirmation with directions."],
          ].map(([s, h, p]) => (
            <div key={s} className="flex flex-col gap-2.5 border-line-soft p-7 [&:not(:last-child)]:border-r">
              <span className="text-[13px] font-bold text-navy">{s}</span>
              <h3 className="font-serif text-[21px] font-medium">{h}</h3>
              <p className="text-[15px] leading-relaxed text-body">{p}</p>
            </div>
          ))}
          <div className="flex flex-col gap-2.5 bg-gold-tint p-7">
            <span className="text-[13px] font-bold text-gold-text">ALWAYS</span>
            <h3 className="font-serif text-[21px] font-medium">Urgent goes to a person</h3>
            <p className="text-[15px] leading-relaxed text-body">Swelling, bleeding, injury or a child in pain is transferred straight to your team, with a summary.</p>
          </div>
        </div>
        <div className="grid gap-4 text-[15px] [grid-template-columns:repeat(auto-fit,minmax(220px,1fr))]">
          {[
            ["Book, move, cancel", "Everything a front desk does on the phone."],
            ["Answers your FAQs", "Timings, location, parking, doctors, starting prices you approve."],
            ["Calls back missed calls", "Reaches out to anyone who hung up before it answered."],
            ["Every call in your log", "Recording, transcript and outcome, ready for reception."],
          ].map(([h, p]) => (
            <div key={h} className="flex flex-col gap-1.5"><strong>{h}</strong><span className="text-body">{p}</span></div>
          ))}
        </div>
      </section>

      {/* Platform */}
      <section id="platform" className="bg-ink-deep text-[#E9EAEA]">
        <div className="mx-auto flex max-w-[1240px] flex-col gap-9 px-6 py-24 sm:px-8">
          <div className="flex flex-wrap items-end justify-between gap-5">
            <div className="flex max-w-[700px] flex-col gap-3">
              <Eyebrow light>ONE PLATFORM</Eyebrow>
              <h2 className="font-serif text-4xl leading-tight tracking-tight sm:text-[46px]">Every call, every visit, every rupee, in one place.</h2>
            </div>
            <p className="max-w-[420px] text-base leading-relaxed text-mist">Reception, each doctor and the owner get their own login. Nobody sees what isn&apos;t theirs to see.</p>
          </div>
          <div className="flex flex-wrap gap-3.5 rounded-3xl bg-paper p-4 text-[#181B1F]">
            <div className="flex max-w-[220px] flex-[1_1_200px] flex-col gap-1.5 rounded-2xl bg-ink p-4 text-sm text-mist">
              <span className="pb-2.5 font-serif text-[19px] text-[#E9EAEA]">radana</span>
              <span className="rounded-lg bg-ink-soft px-2.5 py-2 text-white">Today</span>
              {["Calendar", "Patients", "Payments", "Dantya calls"].map((x) => <span key={x} className="px-2.5 py-2">{x}</span>)}
            </div>
            <div className="flex min-w-0 flex-[999_1_480px] flex-col gap-3">
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {[["Today's patients", "[n]", ""], ["Waiting now", "[n]", ""], ["Booked by Dantya", "[n]", "text-plum"], ["Collected", "₹[—]", ""]].map(([l, v, c]) => (
                  <div key={l} className="rounded-xl border border-line bg-white p-3"><div className="text-xs text-muted">{l}</div><div className={`text-[26px] font-semibold tracking-tight ${c}`}>{v}</div></div>
                ))}
              </div>
              <div className="grid gap-2.5 text-[13px] sm:grid-cols-3">
                <div className="rounded-lg border-l-[3px] border-navy bg-navy-tint p-2.5 text-navy-deep"><strong>10:30 · Chair 1</strong><div>RCT · session 2 · in chair</div></div>
                <div className="rounded-lg border-l-[3px] border-gold bg-gold-tint p-2.5 text-gold-text"><strong>10:45 · Chair 2</strong><div>Walk-in · waiting</div></div>
                <div className="rounded-lg border-l-[3px] border-plum bg-plum-tint p-2.5 text-plum-text"><strong>11:30 · Chair 1</strong><div>Booked by Dantya · new</div></div>
              </div>
              <div className="text-xs text-muted">Illustrative screen</div>
            </div>
          </div>
          <div className="grid gap-px overflow-hidden rounded-2xl border border-ink-line bg-ink-line [grid-template-columns:repeat(auto-fit,minmax(260px,1fr))]">
            {FEATURES.map(([t, d]) => (
              <div key={t} className="flex flex-col gap-2 bg-ink-deep p-6"><h3 className="font-serif text-[19px] font-medium text-[#E9EAEA]">{t}</h3><p className="text-sm leading-relaxed text-mist">{d}</p></div>
            ))}
          </div>
        </div>
      </section>

      {/* Websites */}
      <section id="websites" className="mx-auto flex max-w-[1240px] flex-col gap-8 px-6 py-24 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-5">
          <div className="flex max-w-[700px] flex-col gap-3">
            <Eyebrow>CLINIC WEBSITES</Eyebrow>
            <h2 className="font-serif text-4xl leading-tight tracking-tight sm:text-[46px]">A website your clinic is proud of, built in an afternoon.</h2>
          </div>
          <p className="max-w-[420px] text-base leading-relaxed text-body">Pick a template, add your doctors and photos in Studio, and press Generate. Bookings and calls from the site land with your team.</p>
        </div>
        <div className="grid gap-5 [grid-template-columns:repeat(auto-fit,minmax(300px,1fr))]">
          <a href="/sites/demo-classic" className="card flex flex-col overflow-hidden text-[#181B1F] no-underline">
            <div className="flex h-[200px] flex-col gap-2.5 border-b border-line-soft bg-[#FBFAF7] p-4"><div className="h-2.5 w-2/5 rounded bg-[#1F5F8B]" /><div className="font-serif text-[22px] leading-tight">Gentle, unhurried dental care</div><div className="h-20 rounded-xl bg-[#E7ECEF]" /></div>
            <div className="flex flex-col gap-1 p-4"><strong className="text-[17px]">Classic</strong><span className="text-sm text-body">Calm and trusted. For family practices.</span></div>
          </a>
          <a href="/sites/demo-modern" className="card flex flex-col overflow-hidden text-[#181B1F] no-underline">
            <div className="flex h-[200px] flex-col gap-2.5 border-b border-line-soft bg-[#0E1A24] p-4"><div className="h-2.5 w-[30%] rounded bg-[#4FD1C5]" /><div className="text-[22px] font-bold leading-tight text-white">Precision dentistry, explained</div><div className="h-20 rounded-xl bg-[#1C2C3A]" /></div>
            <div className="flex flex-col gap-1 p-4"><strong className="text-[17px]">Modern</strong><span className="text-sm text-body">Bold and clinical. For implant and specialty centres.</span></div>
          </a>
          <a href="/sites/demo-warm" className="card flex flex-col overflow-hidden text-[#181B1F] no-underline">
            <div className="flex h-[200px] flex-col gap-2.5 border-b border-line-soft bg-[#F7EDE4] p-4"><div className="h-2.5 w-[35%] rounded bg-[#C8553D]" /><div className="font-serif text-[22px] font-semibold leading-tight text-[#3B2A20]">Smiles for every age</div><div className="h-20 rounded-[40px_12px_40px_12px] bg-[#EAD7C6]" /></div>
            <div className="flex flex-col gap-1 p-4"><strong className="text-[17px]">Warm</strong><span className="text-sm text-body">Friendly and soft. For kids and family clinics.</span></div>
          </a>
        </div>
        <div className="flex flex-wrap gap-3 text-[15px]">
          <span className="rounded-full border border-line bg-white px-4 py-2.5 font-medium">yourclinic.radana.in</span>
          <span className="rounded-full border border-line bg-white px-4 py-2.5 font-medium">or www.yourclinic.com</span>
          <span className="rounded-full bg-gold-tint px-4 py-2.5 font-semibold text-gold-text">SEO, updates and a monthly report on the care plan</span>
        </div>
      </section>

      {/* Compare */}
      <section className="border-y border-line bg-paper-soft">
        <div className="mx-auto flex max-w-[1240px] flex-col gap-7 px-6 py-24 sm:px-8">
          <h2 className="font-serif text-4xl tracking-tight sm:text-[42px]">How Radana compares</h2>
          <div className="overflow-x-auto rounded-2xl border border-line bg-white">
            <div className="grid min-w-[880px] grid-cols-[1.5fr_1fr_1fr_1fr_1.2fr] text-[15px]">
              <div className="border-b border-line p-4" />
              <div className="border-b border-line p-4 font-bold text-body">WhatsApp + paper register</div>
              <div className="border-b border-line p-4 font-bold text-body">DIY website builder</div>
              <div className="border-b border-line p-4 font-bold text-body">Typical website agency</div>
              <div className="border-b border-line bg-ink-deep p-4 font-bold text-gold-light">Radana</div>
              {COMPARE.map(([k, a, b, c, d]) => (
                <div key={k} className="contents">
                  <div className="border-b border-line-soft px-5 py-3.5">{k}</div>
                  <div className="border-b border-line-soft px-5 py-3.5 text-muted">{a}</div>
                  <div className="border-b border-line-soft px-5 py-3.5 text-muted">{b}</div>
                  <div className="border-b border-line-soft px-5 py-3.5 text-muted">{c}</div>
                  <div className="border-b border-line-soft bg-navy-tint px-5 py-3.5 font-semibold text-navy-deep">{d}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Clickable demo */}
      <section id="demo" className="border-y border-line bg-white">
        <div className="mx-auto flex max-w-[1240px] flex-col gap-7 px-6 py-20 sm:px-8">
          <div className="flex flex-col gap-2">
            <span className="text-xs font-bold tracking-[0.1em] text-gold-text">SEE HOW IT WORKS</span>
            <h2 className="font-serif text-4xl tracking-tight sm:text-[46px]">One patient, start to finish</h2>
            <p className="max-w-2xl text-[17px] leading-relaxed text-body">Click through a visit at a sample clinic: from the booking to the owner&apos;s numbers.</p>
          </div>
          <DemoTour />
        </div>
      </section>

      {/* Pricing (v2, 12 Dec 2026; numbers from src/lib/plans.ts) */}
      <section id="pricing" className="mx-auto flex max-w-[1240px] flex-col gap-7 px-6 py-24 sm:px-8">
        <div className="flex flex-col gap-2">
          <h2 className="font-serif text-4xl tracking-tight sm:text-[46px]">Simple, monthly pricing</h2>
          <p className="max-w-2xl text-[17px] leading-relaxed text-body">One price per clinic, not per login. Your website, front desk, doctors and owner view in one place.</p>
        </div>
        <div className="grid gap-5 [grid-template-columns:repeat(auto-fit,minmax(250px,1fr))]">
          {PRICE_CARDS.map((c) => (
            <div key={c.plan} className={`card flex flex-col gap-3.5 p-7 ${c.plan === "clinic" ? "border-2 border-navy" : ""}`}>
              <div className="flex items-center justify-between gap-2"><h3 className="font-serif text-2xl font-medium">{PLANS[c.plan].label}</h3>{c.plan === "clinic" && <span className="pill bg-navy-tint text-navy-deep">MOST CLINICS</span>}</div>
              <div><span className="text-[44px] font-semibold tracking-tight">{inr(PLANS[c.plan].priceInr!)}</span><span className="text-muted"> /month</span></div>
              <ul className="flex flex-col gap-1.5 text-[15px] leading-relaxed text-body">{c.points.map((x) => <li key={x}>· {x}</li>)}</ul>
              <Link href={`/onboard?plan=${c.plan}`} className={`${c.plan === "clinic" ? "btn-primary" : "btn-ghost"} mt-auto`}>Start with {PLANS[c.plan].label}</Link>
            </div>
          ))}
          <div className="flex flex-col gap-3.5 rounded-2xl bg-ink-deep p-7 text-[#E9EAEA]">
            <div className="flex items-center justify-between"><h3 className="font-serif text-2xl font-medium">AI receptionist</h3><span className="pill bg-gold-light text-ink-deep">PILOT</span></div>
            <div><span className="text-[44px] font-semibold tracking-tight">+{inr(AI_RECEPTIONIST.priceInr)}</span><span className="text-mist"> /month</span></div>
            <p className="text-[15px] leading-relaxed text-mist">Answers missed and after-hours calls in Kannada, Hindi and English, and books visits. {AI_RECEPTIONIST.minutes} minutes a month, then ₹{AI_RECEPTIONIST.extraPerMinute} a minute. Running with pilot clinics now.</p>
            <a href="mailto:hello@radana.in?subject=AI%20receptionist%20pilot" className="mt-auto rounded-xl bg-gold-light px-4 py-2.5 text-center text-sm font-semibold text-ink-deep no-underline">Join the pilot</a>
          </div>
        </div>
        <div className="card flex flex-wrap items-center justify-between gap-4 p-6">
          <div className="flex flex-col gap-1">
            <h3 className="font-serif text-xl">Want a website designed just for you?</h3>
            <p className="text-[15px] text-body">A custom design instead of our templates: {inr(CUSTOM_WEBSITE_INR)} once, with three rounds of changes. Works with any plan.</p>
          </div>
          <a href="mailto:hello@radana.in?subject=Custom%20website" className="btn-ghost">Ask for a custom website</a>
        </div>
        <p className="text-sm text-muted">Prices are per clinic and exclude 18% GST. One-time setup {inr(SETUP_FEE_INR)}, waived for our first 10 clinics. Pay yearly and get two months free.</p>
      </section>

      {/* FAQ */}
      <section id="faq" className="border-t border-line bg-white">
        <div className="mx-auto flex max-w-[920px] flex-col gap-2 px-6 py-24 sm:px-8">
          <h2 className="mb-4 font-serif text-4xl tracking-tight sm:text-[42px]">Questions clinics ask</h2>
          {FAQS.map(([q, a]) => (
            <details key={q} className="group border-b border-line-soft py-4">
              <summary className="cursor-pointer list-none text-[17px] font-semibold">{q}</summary>
              <p className="pt-2 text-[15px] leading-relaxed text-body">{a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="bg-ink-deep text-[#E9EAEA]">
        <div className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-7 px-6 py-24 sm:px-8">
          <div className="flex max-w-[640px] flex-col gap-3">
            <h2 className="font-serif text-4xl leading-tight tracking-tight sm:text-[50px]">Care that starts <span className="text-gold-light">with the first call.</span></h2>
            <p className="text-[17px] text-mist">Register in minutes, see your clinic set up, and go live after a quick review.</p>
          </div>
          <Link href="/onboard" className="rounded-full bg-gold-light px-7 py-4 text-[17px] font-semibold text-ink-deep no-underline">Start onboarding</Link>
        </div>
        <footer className="mx-auto flex max-w-[1240px] flex-wrap justify-between gap-3 border-t border-ink-line px-6 pb-8 pt-6 text-sm text-[#8C929A] sm:px-8">
          <span>radana · Sanskrit for tooth. dantya · Sanskrit for &quot;good for teeth&quot;.</span>
          <span className="flex gap-5">
            <a href="mailto:hello@radana.in" className="text-mist">hello@radana.in</a>
            <a href="/privacy" className="text-mist">Privacy</a>
            <a href="/terms" className="text-mist">Terms</a>
          </span>
        </footer>
      </section>
      <ToothChat />
    </main>
  );
}

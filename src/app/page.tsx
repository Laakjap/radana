import Link from "next/link";
import { PLANS, inr, AI_RECEPTIONIST, CUSTOM_WEBSITE_INR, SETUP_FEE_INR } from "@/lib/plans";
import DantyaDemo from "@/components/marketing/DantyaDemo";
import DemoTour from "@/components/marketing/DemoTour";
import ToothChat from "@/components/marketing/ToothChat";
import ProductShot from "@/components/marketing/ProductShot";
import { Logo } from "@/components/marketing/Brand";
import { featureOn } from "@/lib/features";

// Re-read the homepage switch every 5 minutes; Ops toggles also refresh it at once.
export const revalidate = 300;

// Homepage v3 (14 Dec 2026): leads with the clinic system, not the website. Prices come from src/lib/plans.ts.
// Every claim here must be true today; anything not built yet says "Coming soon".

/** "Book a demo" opens WhatsApp when NEXT_PUBLIC_DEMO_WHATSAPP (digits, with country code) is set, else our own form (an email link does nothing on computers without a mail app). */
function demoHref() {
  const n = (process.env.NEXT_PUBLIC_DEMO_WHATSAPP || "").replace(/\D/g, "");
  return n ? `https://wa.me/${n}?text=${encodeURIComponent("Hi Radana, I'd like a 15-minute demo for my clinic.")}` : "/book-demo";
}

const JOBS = [
  {
    tag: "Get found", title: "A website patients trust",
    points: [["Your site on yourclinic.radana.in or your own domain", ""], ["Google-ready: dentist details, sitemap, page titles", ""], ["Edit doctors, photos and treatments yourself; we check every change", ""]],
  },
  {
    tag: "Get booked", title: "Every booking on one calendar",
    points: [["Booking requests from your website, straight to Today", ""], ["Walk-ins and phone bookings in seconds", ""], ["Patients book by WhatsApp message", "Coming soon"]],
  },
  {
    tag: "Run the day", title: "Reception, doctors and owner",
    points: [["Calendar by chair, check-in to done, no-shows", ""], ["Doctor’s visit notes, tooth-wise, signed and sent to the desk", ""], ["Owner sees money, dues and each doctor’s day", ""]],
  },
  {
    tag: "Get paid", title: "Bills, dues and e-receipts",
    points: [["Bills from the doctor’s treatments, discounts, part payments", ""], ["UPI, card or cash; dues tracked per patient", ""], ["Receipt link sent on the clinic’s WhatsApp", ""]],
  },
] as const;

// Simple line icons for the four jobs: globe, calendar, people, receipt.
const JOB_ICONS = [
  <path key="g" d="M12 3a9 9 0 100 18 9 9 0 000-18zm0 0c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9m0-18C9.5 5.6 8.2 8.6 8.2 12s1.3 6.4 3.8 9M3.5 9h17M3.5 15h17" />,
  <path key="c" d="M7 3v3m10-3v3M4 8h16M5 5h14a1 1 0 011 1v13a1 1 0 01-1 1H5a1 1 0 01-1-1V6a1 1 0 011-1zm3 7h3v3H8z" />,
  <path key="p" d="M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zm-6 9c.6-3.4 3-5.5 6-5.5s5.4 2.1 6 5.5M16 4.5a3.5 3.5 0 010 6.5M18 14.8c1.6.8 2.7 2.6 3 5.2" />,
  <path key="r" d="M6 3h12v18l-3-2-3 2-3-2-3 2V3zm3 5h6m-6 4h6m-6 4h3" />,
];
const JOB_TONES = ["from-teal-light to-teal", "from-[#7DB2FF] to-navy", "from-teal to-navy", "from-gold-light to-gold"];

const TRUST = [
  ["Stored in India", "Patient records stay on servers in Mumbai."],
  ["Each role sees only its part", "Reception never sees clinical notes. Doctors see their own patients."],
  ["Every opening logged", "Each time someone opens a patient record, it is logged by patient code."],
  ["Your data, your clinic", "Export everything at any time. Radana works on your behalf."],
];

const PRICE_CARDS: { plan: "website" | "clinic" | "clinic_pro"; tagline: string; points: string[]; soon?: string[] }[] = [
  { plan: "website", tagline: "Get found and booked", points: ["Clinic website on yourclinic.radana.in", "Booking requests to your phone and Studio", "Google set-up: dentist details, sitemap", "Edit it yourself; every change checked"], soon: ["WhatsApp booking assistant"] },
  { plan: "clinic", tagline: "Run the whole clinic", points: ["Everything in Basic", "Reception, doctor and owner logins", "Calendar by chair, patients, walk-ins", "Bills, part payments, WhatsApp e-receipts", "Up to 3 chairs"], soon: ["Review requests and a monthly SEO report"] },
  { plan: "clinic_pro", tagline: "Add AI", points: ["Everything in Pro, no chair limit", `AI visit notes, ${PLANS.clinic_pro.aiNotes} a month, in Indian languages`], soon: [`AI receptionist, after hours or 24/7: ${AI_RECEPTIONIST.minutes} minutes a month, then ₹${AI_RECEPTIONIST.extraPerMinute} a minute`] },
];

const FAQS = [
  ["How long does it take to start?", "Sign up in about five minutes. We check your clinic, usually within a working day, and send the logins. Most clinics add their chairs, prices and team and see their first patient the same day."],
  ["Can I bring my existing patient records?", "Yes. Send us your Excel or CSV file and we help with the first import."],
  ["Do I need new computers or a new phone number?", "No. Radana runs in the browser on any computer, tablet or phone. Your clinic keeps its number."],
  ["Who can see patient notes?", "Only doctors and the owner. Reception sees treatments, bills and the next visit, never the clinical notes. Every record opening is logged."],
  ["Will patients know they are talking to AI?", "Yes. The AI receptionist says it is an AI assistant at the start of every call, and urgent cases such as swelling, bleeding or injury go straight to your staff."],
  ["Who looks after my website and Google listing?", "You can edit it yourself in Studio and we check every change. On Pro we also send review requests and a monthly SEO report (coming soon)."],
  ["Who owns the patient data?", "Your clinic does. Radana processes it on your behalf and you can export everything at any time."],
];

function Eyebrow({ children, light = false }: { children: React.ReactNode; light?: boolean }) {
  return <span className={`text-[13px] font-bold uppercase tracking-[0.12em] ${light ? "text-teal-light" : "text-teal-deep"}`}>{children}</span>;
}

function Soon() {
  return <span className="ml-1.5 whitespace-nowrap rounded-full bg-gold-tint px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-gold-text">Coming soon</span>;
}

// Homepage v5 (switch "home_v5" in Ops → Settings): sells the outcome, not the modules.
// Every claim is true today; automatic WhatsApp and recalls stay "Coming soon".
const STEPS: [string, string, string, boolean][] = [
  ["1", "Enquiry comes in", "Website booking, the \u201cAsk us\u201d chat, a walk-in or a phone call. All land on one reception desk.", false],
  ["2", "Booked on a chair", "Reception books in seconds and sends the WhatsApp confirmation in one tap.", false],
  ["3", "Treated and billed", "Doctor notes and prescription, then the bill and a WhatsApp receipt.", false],
  ["4", "Brought back", "The doctor sets the next visit, so reception knows who to book. Automatic recalls are next.", true],
];

export default async function Home() {
  const demo = demoHref();
  const v5 = await featureOn("home_v5");
  return (
    <main className="bg-clinic text-ink">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0B2049]/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-4 px-6 py-4 sm:px-8">
          <Logo dark size={30} />
          <nav className="hidden gap-7 text-[15px] font-medium md:flex">
            {[["#product", "Product"], ["#demo", "How it works"], ["#ai", "AI"], ["#pricing", "Pricing"], ["#faq", "FAQ"]].map(([h, l]) => (
              <a key={h} href={h} className="text-[#DCE6F5] no-underline hover:text-white">{l}</a>
            ))}
          </nav>
          <div className="flex gap-2.5">
            <Link href="/studio" className="rounded-full border border-white/30 px-4 py-2.5 text-sm font-semibold text-white no-underline hover:border-white">Sign in</Link>
            <a href={demo} className="rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-ink no-underline hover:bg-navy-tint">Book a demo</a>
          </div>
        </div>
      </header>

      {/* Hero: deep navy with a blue glow behind the product screen */}
      <div className="relative overflow-hidden bg-[#0B2049] bg-[radial-gradient(ellipse_at_78%_40%,rgba(31,95,204,0.55),transparent_55%),radial-gradient(ellipse_at_10%_100%,rgba(18,194,176,0.22),transparent_50%)]">
      <section className="mx-auto grid max-w-[1240px] items-center gap-12 px-6 pb-24 pt-16 sm:px-8 lg:grid-cols-[1fr_1.1fr]">
        <div className="flex min-w-0 flex-col gap-6">
          {v5 ? (
            <>
              <span className="self-start rounded-full border border-teal-light/40 bg-teal-light/10 px-3.5 py-1.5 text-[13px] font-semibold text-teal-light">For dental clinics with 1–5 chairs</span>
              <h1 className="font-serif text-[44px] leading-[1.04] text-white sm:text-[60px]">Every enquiry answered, booked and <span className="bg-gradient-to-r from-teal-light to-[#7DB2FF] bg-clip-text text-transparent">followed up.</span></h1>
              <p className="max-w-[540px] text-lg leading-relaxed text-[#C5D3E6]">
                Your clinic website, front desk, doctor notes and bills in one place, so no patient slips through between the phone, WhatsApp and the appointment book.
              </p>
            </>
          ) : (
            <>
              <span className="self-start rounded-full border border-teal-light/40 bg-teal-light/10 px-3.5 py-1.5 text-[13px] font-semibold text-teal-light">Dental clinic software, made in India</span>
              <h1 className="font-serif text-[44px] leading-[1.04] text-white sm:text-[64px]">Run your whole dental clinic on <span className="bg-gradient-to-r from-teal-light to-[#7DB2FF] bg-clip-text text-transparent">one system.</span></h1>
              <p className="max-w-[540px] text-lg leading-relaxed text-[#C5D3E6]">
                Your website and bookings, a chair calendar for reception, visit notes for doctors, and bills and dues for the owner. One login each, one price per clinic.
              </p>
            </>
          )}
          <div className="flex flex-wrap gap-3">
            <a href={demo} className="rounded-full bg-white px-6 py-4 font-semibold text-ink no-underline hover:bg-navy-tint">Book a 15-minute demo</a>
            <Link href="/demo" className="rounded-full border border-white/40 px-6 py-4 font-semibold text-white no-underline hover:border-white">Try the live demo →</Link>
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-[#A9BCD6]">
            <span>✓ Data stored in India</span><span>✓ Set up in a day</span><span>✓ No per-login fees</span>
          </div>
        </div>
        <ProductShot />
      </section>
      </div>

      <section className="border-b border-line-soft bg-navy-tint">
        <div className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-x-8 gap-y-3 px-6 py-5 text-[15px] text-body sm:px-8">
          <span className="font-semibold text-ink">Built for</span>
          {["Solo dentists", "2 to 5 chair clinics", "New clinics", "Implant and specialty centres"].map((x) => <span key={x}>{x}</span>)}
        </div>
      </section>

      {v5 && (
        <section id="how" className="mx-auto flex max-w-[1240px] flex-col gap-8 px-6 pt-24 sm:px-8">
          <div className="flex max-w-[760px] flex-col gap-3">
            <Eyebrow>How it works</Eyebrow>
            <h2 className="font-serif text-4xl leading-tight sm:text-[46px]">How a patient moves through Radana.</h2>
          </div>
          <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map(([n, t, d, soon]) => (
              <li key={n} className="flex flex-col gap-2 rounded-2xl border border-line bg-white p-6">
                <span className={`font-bold ${soon ? "text-teal" : "text-navy"}`}>{n}</span>
                <strong className="text-lg text-ink">{t}</strong>
                <span className="text-[15px] leading-relaxed text-body">{d}{soon && <Soon />}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      {/* Four jobs */}
      <section id="product" className="mx-auto flex max-w-[1240px] scroll-mt-20 flex-col gap-10 px-6 py-24 sm:px-8">
        <div className="flex max-w-[760px] flex-col gap-3">
          <Eyebrow>What Radana does</Eyebrow>
          <h2 className="font-serif text-4xl leading-tight sm:text-[46px]">From the first search to the final receipt.</h2>
          <p className="text-[17px] leading-relaxed text-body">The booking, the chair, the doctor’s notes and the bill are one record. Nothing is typed twice.</p>
        </div>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {JOBS.map((j, i) => (
            <div key={j.tag} className="flex flex-col gap-3 rounded-2xl border border-line bg-white p-6 shadow-[0_12px_32px_-24px_rgba(15,42,92,0.45)]">
              <span className={`flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br text-white ${JOB_TONES.at(i)}`} aria-hidden>
                <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{JOB_ICONS.at(i)}</svg>
              </span>
              <span className="text-[13px] font-bold uppercase tracking-wide text-teal">{j.tag}</span>
              <h3 className="font-serif text-[21px] leading-snug">{j.title}</h3>
              <ul className="flex flex-col gap-2.5 text-[15px] leading-relaxed text-body">
                {j.points.map(([p, soon]) => <li key={p} className="flex gap-2"><span className="text-teal">✓</span><span>{p}{soon && <Soon />}</span></li>)}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* Clickable demo */}
      <section id="demo" className="scroll-mt-20 border-y border-line-soft bg-paper">
        <div className="mx-auto flex max-w-[1240px] flex-col gap-7 px-6 py-20 sm:px-8">
          <div className="flex flex-col gap-2">
            <Eyebrow>See how it works</Eyebrow>
            <h2 className="font-serif text-4xl sm:text-[46px]">One patient, start to finish</h2>
            <p className="max-w-2xl text-[17px] leading-relaxed text-body">Click through a visit at a sample clinic: from the booking to the owner’s numbers.</p>
          </div>
          <DemoTour />
        </div>
      </section>

      {/* AI */}
      <section id="ai" className="scroll-mt-20 bg-[#EAF2FD] text-ink">
        <div className="mx-auto grid max-w-[1240px] items-center gap-12 px-6 py-24 sm:px-8 lg:grid-cols-2">
          <div className="flex flex-col gap-6">
            <Eyebrow>AI on the Advanced plan</Eyebrow>
            <h2 className="font-serif text-4xl leading-tight sm:text-[46px]">AI where clinics lose time and patients.</h2>
            <div className="flex flex-col gap-5">
              <div className="flex flex-col gap-1.5">
                <h3 className="font-serif text-xl">AI visit notes</h3>
                <p className="text-[15px] leading-relaxed text-body">With the patient’s consent, Radana listens to the consult in Kannada, Hindi or English and drafts the notes and treatments. The doctor approves every word. Audio is never stored, and no name or phone number is sent to the AI.</p>
              </div>
              <div className="flex flex-col gap-1.5">
                <h3 className="font-serif text-xl">AI receptionist <Soon /></h3>
                <p className="text-[15px] leading-relaxed text-body">Answers the calls your team misses, after hours or round the clock, says it is an AI assistant, books the real slot and sends a WhatsApp confirmation. Urgent cases go straight to your staff.</p>
              </div>
            </div>
          </div>
          <DantyaDemo />
        </div>
      </section>

      {/* Trust */}
      <section className="mx-auto flex max-w-[1240px] flex-col gap-10 px-6 py-24 sm:px-8">
        <div className="flex max-w-[760px] flex-col gap-3">
          <Eyebrow>Privacy by design</Eyebrow>
          <h2 className="font-serif text-4xl leading-tight sm:text-[46px]">Patient records handled the way a clinic should.</h2>
        </div>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {TRUST.map(([t, d]) => (
            <div key={t} className="flex flex-col gap-2 rounded-2xl bg-teal-tint p-6">
              <h3 className="font-serif text-lg text-teal-deep">{t}</h3>
              <p className="text-[15px] leading-relaxed text-[#2B4A5E]">{d}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Websites */}
      <section id="websites" className="border-y border-line-soft bg-paper">
        <div className="mx-auto flex max-w-[1240px] flex-col gap-8 px-6 py-24 sm:px-8">
          <div className="flex flex-wrap items-end justify-between gap-5">
            <div className="flex max-w-[700px] flex-col gap-3">
              <Eyebrow>Clinic websites</Eyebrow>
              <h2 className="font-serif text-4xl leading-tight sm:text-[46px]">Six designs, one for every kind of clinic.</h2>
            </div>
            <p className="max-w-[440px] text-base leading-relaxed text-body">Pick a look, add your doctors and photos in Studio, and publish. Want something made just for you? A custom design is {inr(CUSTOM_WEBSITE_INR)} once, with three rounds of changes.</p>
          </div>
          <div className="grid gap-5 md:grid-cols-3">
            {[
              ["/sites/demo-classic", "Classic", "Calm and trusted. For family practices.", "bg-[#FBFAF7]", "bg-[#1F5F8B]", "text-ink", "Gentle, unhurried dental care", "bg-[#E7ECEF]"],
              ["/sites/demo-modern", "Modern", "Bold and clinical. For implant and specialty centres.", "bg-[#0E1A24]", "bg-[#4FD1C5]", "text-white", "Precision dentistry, explained", "bg-[#1C2C3A]"],
              ["/sites/demo-warm", "Warm", "Friendly and soft. For kids and family clinics.", "bg-[#F7EDE4]", "bg-[#C8553D]", "text-[#3B2A20]", "Smiles for every age", "bg-[#EAD7C6]"],
              ["/sites/demo-premium", "Premium", "Dark and gold, big photos. For implant and cosmetic clinics.", "bg-[#0D0D0F]", "bg-[#C8A45C]", "text-[#F2EEE6]", "Considered dentistry, designed around you", "bg-[#1E1B16]"],
              ["/sites/demo-specialist", "Specialist", "The doctor first: credentials and cases. For specialists.", "bg-[#F4F7FC]", "bg-[#1F5FCC]", "text-[#14213D]", "Gum care and implants by a specialist", "bg-[#E5EAF2]"],
              ["/sites/demo-multibranch", "Multi-branch", "Every location with its timings, booking by branch.", "bg-[#0E9384]", "bg-white", "text-white", "Three clinics, one standard of care", "bg-[#0B6F65]"],
            ].map(([href, name, note, bg, bar, text, line, block]) => (
              <a key={name} href={href} className="flex flex-col overflow-hidden rounded-2xl border border-line-soft bg-white text-ink no-underline hover:border-teal">
                <div className={`flex h-[190px] flex-col gap-2.5 border-b border-line-soft p-4 ${bg}`}><div className={`h-2.5 w-2/5 rounded ${bar}`} /><div className={`font-serif text-[21px] leading-tight ${text}`}>{line}</div><div className={`h-20 rounded-xl ${block}`} /></div>
                <div className="flex flex-col gap-1 p-4"><strong className="text-[17px]">{name}</strong><span className="text-sm text-body">{note}</span></div>
              </a>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing v3 */}
      <section id="pricing" className="mx-auto flex max-w-[1240px] scroll-mt-20 flex-col gap-8 px-6 py-24 sm:px-8">
        <div className="flex flex-col gap-2">
          <Eyebrow>Pricing</Eyebrow>
          <h2 className="font-serif text-4xl sm:text-[46px]">One price per clinic, not per login.</h2>
          <p className="max-w-2xl text-[17px] leading-relaxed text-body">Monthly, before 18% GST. Start on any plan and move up when you’re ready.</p>
        </div>
        <div className="grid gap-5 md:grid-cols-3">
          {PRICE_CARDS.map((c) => {
            const pro = c.plan === "clinic";
            return (
              <div key={c.plan} className={`flex flex-col gap-4 rounded-2xl bg-white p-7 ${pro ? "border-2 border-navy shadow-[0_18px_40px_-24px_rgba(31,95,204,0.45)]" : "border border-line"}`}>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-serif text-2xl">{PLANS[c.plan].label}</h3>
                  {pro && <span className="rounded-full bg-navy px-3 py-1 text-xs font-bold uppercase tracking-wide text-white">Most clinics</span>}
                </div>
                <p className="-mt-2 text-sm font-semibold text-teal-deep">{c.tagline}</p>
                <div><span className="text-[44px] font-semibold tracking-tight">{inr(PLANS[c.plan].priceInr!)}</span><span className="text-body"> /month</span></div>
                <ul className="flex flex-col gap-2 text-[15px] leading-relaxed text-body">
                  {c.points.map((x) => <li key={x} className="flex gap-2"><span className="text-teal">✓</span><span>{x}</span></li>)}
                  {c.soon?.map((x) => <li key={x} className="flex gap-2"><span className="text-teal">✓</span><span>{x}<Soon /></span></li>)}
                </ul>
                <Link href={`/onboard?plan=${c.plan}`} className={`mt-auto rounded-xl px-4 py-3 text-center font-semibold no-underline ${pro ? "bg-navy text-white hover:bg-navy-deep" : "border border-line text-ink hover:border-navy"}`}>Start with {PLANS[c.plan].label}</Link>
              </div>
            );
          })}
        </div>
        <p className="text-sm text-body">One-time setup {inr(SETUP_FEE_INR)}, waived for our first 10 clinics. Custom website {inr(CUSTOM_WEBSITE_INR)} once. Pay yearly and get two months free.</p>
      </section>

      {/* FAQ */}
      <section id="faq" className="scroll-mt-20 border-t border-line-soft bg-paper">
        <div className="mx-auto flex max-w-[920px] flex-col gap-2 px-6 py-24 sm:px-8">
          <h2 className="mb-4 font-serif text-4xl sm:text-[42px]">Questions clinics ask</h2>
          {FAQS.map(([q, a]) => (
            <details key={q} className="group border-b border-line-soft py-4">
              <summary className="cursor-pointer list-none text-[17px] font-semibold">{q}</summary>
              <p className="pt-2 text-[15px] leading-relaxed text-body">{a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="bg-[#0B2049] bg-[radial-gradient(ellipse_at_85%_50%,rgba(31,95,204,0.5),transparent_60%)] text-white">
        <div className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-7 px-6 py-20 sm:px-8">
          <div className="flex max-w-[640px] flex-col gap-3">
            <h2 className="font-serif text-4xl leading-tight sm:text-[48px]">See your clinic on Radana in 15 minutes.</h2>
            <p className="text-[17px] text-[#C5D3E6]">We’ll set up a sample with your chairs and treatments and walk you through a day.</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <a href={demo} className="rounded-full bg-white px-7 py-4 text-[17px] font-semibold text-ink no-underline hover:bg-navy-tint">Book a demo</a>
            <Link href="/demo" className="rounded-full border border-white/40 px-7 py-4 text-[17px] font-semibold text-white no-underline hover:border-white">Try the live demo</Link>
          </div>
        </div>
      </section>
      <footer className="border-t border-line-soft bg-white">
        <div className="mx-auto flex max-w-[1240px] flex-wrap justify-between gap-3 px-6 py-8 text-sm text-muted sm:px-8">
          <span className="flex items-center gap-3"><Logo size={20} href={null} /> · Sanskrit for tooth · Made in Bengaluru</span>
          <span className="flex gap-5">
            <a href="mailto:hello@radana.in" className="text-ink">hello@radana.in</a>
            <a href="/privacy" className="text-ink">Privacy</a>
            <a href="/terms" className="text-ink">Terms</a>
          </span>
        </div>
      </footer>
      <ToothChat />
    </main>
  );
}

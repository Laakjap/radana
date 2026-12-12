"use client";
// "See how it works": one patient's visit in six clicks, with sample data. Nothing is saved.
import { useState } from "react";
import Link from "next/link";

type Step = { who: string; title: string; caption: string; action: string; screen: React.ReactNode };

const Pill = ({ children, tone = "bg-paper-soft text-body" }: { children: React.ReactNode; tone?: string }) => <span className={`pill ${tone}`}>{children}</span>;
const Row = ({ a, b, strong }: { a: string; b: string; strong?: boolean }) => <div className={`flex justify-between gap-3 border-b border-line-soft py-1.5 ${strong ? "font-semibold" : ""}`}><span>{a}</span><span className="tabular-nums">{b}</span></div>;

function Screen({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-sm">
      <div className="flex items-center gap-2 border-b border-line bg-paper px-4 py-2 text-xs text-muted">
        <span className="h-2.5 w-2.5 rounded-full bg-line" /><span className="h-2.5 w-2.5 rounded-full bg-line" /><span className="h-2.5 w-2.5 rounded-full bg-line" /><span className="ml-2 font-medium">{title}</span>
      </div>
      <div className="flex flex-1 flex-col gap-3 p-5 text-sm">{children}</div>
    </div>
  );
}

const STEPS: Step[] = [
  {
    who: "Patient", title: "A patient books on your website", action: "Send request",
    caption: "They find your clinic on Google, open your Radana website on their phone and pick a treatment, a day and a time.",
    screen: (
      <Screen title="smilecare.radana.in">
        <strong className="font-serif text-2xl">Smile Care, HSR Layout</strong>
        <span className="text-body">Book a visit</span>
        <div className="grid grid-cols-2 gap-2">
          <span className="rounded-xl border border-line px-3 py-2">Asha · 98450 12345</span>
          <span className="rounded-xl border border-line px-3 py-2">Tooth pain</span>
          <span className="rounded-xl border-2 border-navy bg-navy-tint px-3 py-2 font-semibold text-navy-deep">Mon 14 Dec</span>
          <span className="rounded-xl border-2 border-navy bg-navy-tint px-3 py-2 font-semibold text-navy-deep">Morning</span>
        </div>
        <span className="text-xs text-muted">After hours, the AI receptionist (in pilot) can take the same request over a phone call.</span>
      </Screen>
    ),
  },
  {
    who: "Reception", title: "Reception puts it on the calendar", action: "Put on calendar",
    caption: "The request lands in Today. One tap books it on a chair with a doctor, reusing the patient's record if the number is known.",
    screen: (
      <Screen title="Radana · Today">
        <div className="flex items-center justify-between"><strong className="text-lg">Today · Mon 14 Dec</strong><Pill tone="bg-navy-tint text-navy-deep">1 new request</Pill></div>
        <div className="grid grid-cols-3 gap-2 text-xs">
          {["Chair 1 · Dr. Meera", "Chair 2 · Dr. Rao", "Hygiene"].map((c) => <strong key={c}>{c}</strong>)}
          <span className="rounded-lg bg-[#E4EEE6] p-2">10:00 Ravi · Done</span><span className="rounded-lg bg-gold-tint p-2">10:00 Priya · In chair</span><span className="rounded-lg bg-paper-soft p-2">10:30 Anil · Booked</span>
          <span className="rounded-lg border-2 border-dashed border-navy p-2 font-semibold text-navy-deep">10:30 Asha · Tooth pain</span><span className="rounded-lg bg-navy-tint p-2">11:00 Suresh · Checked in</span><span />
        </div>
        <div className="rounded-xl border border-line p-3"><strong>Asha</strong> · Website · Mon morning · tooth pain</div>
      </Screen>
    ),
  },
  {
    who: "Doctor", title: "The doctor talks; notes write themselves", action: "Sign notes",
    caption: "With the patient's agreement, the doctor records the consult in Kannada, Hindi or English. Radana drafts the notes; the doctor checks every line and signs.",
    screen: (
      <Screen title="Radana · Visit · Asha, 34 F">
        <div className="flex items-center gap-2 rounded-xl bg-ink p-3 text-paper"><span className="h-2.5 w-2.5 rounded-full bg-[#F08A6B]" />AI notes · recorded 2:14 · patient agreed</div>
        <Row a="Complaint" b="Pain lower left, 2 days" /><Row a="Findings" b="Deep caries on 36" /><Row a="Diagnosis" b="Irreversible pulpitis 36" /><Row a="Done today" b="Access opening, temporary filling" />
        <div className="flex gap-2"><Pill tone="bg-navy-tint text-navy-deep">36 · caries</Pill><Pill>AI draft · check before signing</Pill></div>
      </Screen>
    ),
  },
  {
    who: "Doctor", title: "One tap sends the bill and next visit to the desk", action: "Send to reception",
    caption: "Treatment comes from your own price list. Reception sees what to bill and when to book next, never the clinical notes.",
    screen: (
      <Screen title="Radana · Send to reception">
        <Row a="Consultation" b="₹500" /><Row a="IOPA X-ray · 36" b="₹300" /><Row a="RCT · session 1 of 3" b="₹4,500" /><Row a="Total" b="₹5,300" strong />
        <div className="flex flex-wrap gap-2"><Pill tone="bg-navy-tint text-navy-deep">Next visit: 1 week</Pill><Pill>45 min</Pill><Pill>With Dr. Meera</Pill></div>
        <span className="text-body">Note for reception: give the after-care sheet.</span>
      </Screen>
    ),
  },
  {
    who: "Reception", title: "Bill, take payment, send the receipt", action: "Send receipt on WhatsApp",
    caption: "UPI, card or cash, part payments allowed; the balance stays as a due. The receipt and next visit go to the patient on WhatsApp.",
    screen: (
      <Screen title="Radana · Bill R-0042">
        <Row a="Total" b="₹5,300" strong /><Row a="Paid by UPI" b="₹3,000" /><Row a="Due" b="₹2,300" strong />
        <div className="rounded-xl bg-[#E4EEE6] p-3 text-[#24563A]"><strong className="block text-xs">WHATSAPP TO ASHA</strong>Hello Asha, thank you for visiting Smile Care. Paid ₹3,000, ₹2,300 due. Receipt R-0042: radana.in/r/… Your next visit is Mon, 21 Dec at 10:30 am.</div>
      </Screen>
    ),
  },
  {
    who: "Owner", title: "The owner sees the day", action: "Start with Clinic",
    caption: "Money in, money due, patients seen, no-shows and each doctor's numbers, live from anywhere.",
    screen: (
      <Screen title="Radana · Overview">
        <div className="grid grid-cols-2 gap-2">
          {[["Collected", "₹38,400"], ["Due", "₹9,600"], ["Patients seen", "18"], ["No-shows", "2"]].map(([a, b]) => <div key={a} className="rounded-xl border border-line p-3"><span className="text-xs text-muted">{a}</span><strong className="block font-serif text-2xl font-medium">{b}</strong></div>)}
        </div>
        <Row a="Dr. Meera · seen 9" b="notes signed 9 of 9" /><Row a="Dr. Rao · seen 7" b="notes signed 6 of 7" />
        <span className="text-xs text-muted">Sample numbers.</span>
      </Screen>
    ),
  },
];

export default function DemoTour() {
  const [i, setI] = useState(0);
  const s = STEPS[i];
  const last = i === STEPS.length - 1;
  return (
    <div className="flex flex-col gap-5">
      <ol className="flex flex-wrap gap-2" aria-label="Steps">
        {STEPS.map((x, k) => (
          <li key={k}><button aria-current={k === i ? "step" : undefined} onClick={() => setI(k)} className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${k === i ? "border-ink bg-ink text-white" : k < i ? "border-line bg-paper-soft text-body" : "border-line bg-white text-muted"}`}>{k + 1}. {x.who}</button></li>
        ))}
      </ol>
      <div className="grid items-stretch gap-6 lg:grid-cols-[1fr_1.3fr]">
        <div className="flex flex-col justify-center gap-4">
          <span className="text-xs font-bold tracking-[0.1em] text-gold-text">STEP {i + 1} OF {STEPS.length} · {s.who.toUpperCase()}</span>
          <h3 className="font-serif text-3xl leading-tight">{s.title}</h3>
          <p className="text-[16px] leading-relaxed text-body">{s.caption}</p>
          <div className="flex flex-wrap gap-2">
            {i > 0 && <button className="btn-ghost" onClick={() => setI(i - 1)}>Back</button>}
            {last ? <Link href="/onboard?plan=clinic" className="btn-primary">{s.action}</Link> : <button className="btn-primary" onClick={() => setI(i + 1)}>{s.action} →</button>}
          </div>
        </div>
        <div className="min-h-[340px]" aria-live="polite">{s.screen}</div>
      </div>
    </div>
  );
}

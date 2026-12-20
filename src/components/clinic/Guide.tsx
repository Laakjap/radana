"use client";
// "On this screen" tips: what to fill here and what happens next, plus where this screen sits in a
// patient's journey. Always shown in the demo clinic; elsewhere until the person hides it.
import { useEffect, useState } from "react";
import type { NavKey } from "./Shell";
export type GuideKey = NavKey | "visit" | "bill" | "patient";

const JOURNEY = ["Booking", "On a chair", "Doctor signs", "Bill and pay", "Owner sees it"];

const TIPS: Record<GuideKey, { step: number | null; here: string; fill: string[]; next: string }> = {
  owner: { step: 4, here: "Your clinic at a glance: money in, money still due, patients seen and no-shows, by doctor and by source.", fill: ["Nothing to fill here. Switch Today, 7 days or This month at the top right.", "Finish setting up (if shown) lists what is still missing."], next: "Open Today to see the front desk, or Team and settings to add chairs, prices and people." },
  today: { step: 1, here: "The front desk. One column per chair, today’s patients in time order.", fill: ["+ Book: a patient who phones. + Walk-in: someone at the desk now.", "New requests (right): website bookings. Put on calendar picks a chair and time.", "When a patient arrives, open them on the calendar and mark Arrived."], next: "The doctor sees arrived patients in their list. After they sign, the patient shows under From doctors: Take payment." },
  doctor: { step: 2, here: "Your patients for today, in time order, with who has arrived.", fill: ["Open a patient when they are in the chair."], next: "On the visit you write notes, pick treatments and Sign and send to reception." },
  enquiries: { step: 5, here: "Where your patients come from, how many get booked and come in, and who still needs a call.", fill: ["Pick 7, 30 or 90 days.", "Work down \"Follow up today\": tap WhatsApp to message each patient."], next: "Once someone is booked or comes in, they drop off the follow-up list by themselves." },
  ai: { step: null, here: "Ask Radana AI about today, bookings and money, or tell it what to book, move or mark.", fill: ["Type a question or a job, e.g. \"book P-0012 tomorrow 11 am\".", "Check the card it shows, then press Confirm."], next: "The change appears on the Reception desk straight away, under your name in the activity log." },
  patients: { step: null, here: "Every patient of the clinic. Search by name, phone or patient code.", fill: ["Open a patient for their visits, bills and dues.", "New patients are added when reception books them."], next: "From a patient you can make a bill or book their next visit." },
  money: { step: 3, here: "Bills, payments and who still owes money.", fill: ["Open a bill to take a payment (UPI, card or cash).", "Part payments are fine: the rest stays as due."], next: "Send the receipt on WhatsApp; the owner’s overview updates at once." },
  website: { step: null, here: "Your clinic’s website. Edit it step by step using the list on the left.", fill: ["Each step saves as you go. Open preview to see it as patients will.", "Fix anything shown in red, then Submit changes."], next: "Radana checks the changes and publishes them, usually within a working day. Use the sidebar to go back to the clinic." },
  visit: { step: 2, here: "One patient’s visit. Your notes stay private to doctors and the owner.", fill: ["Write the notes, or press Record with AI and approve the draft.", "Add what you did today from the price list (with the tooth).", "Pick the next visit and, if needed, a note for reception."], next: "Sign and send: reception sees the treatments, next visit and your note, then bills the patient." },
  bill: { step: 3, here: "A bill for one patient.", fill: ["Treatments the doctor sent are already added. Add more from the price list, or Something else for a one-off item.", "Give a discount if needed, then Make bill."], next: "Take the payment (all or part), then send the receipt link on WhatsApp. What is unpaid shows as due." },
  patient: { step: null, here: "Everything about one patient: details, visits, bills and dues.", fill: ["Edit details or medical alerts here.", "Make a bill or book the next visit from this page."], next: "Back to Patients or Today from the sidebar." },
  settings: { step: null, here: "Set up once: chairs, prices and the team.", fill: ["Chairs: one calendar column each.", "Prices: used for treatments and bills (₹0 items still need a price).", "Team: each person gets their own login for their role."], next: "Reception and doctors get an email to set their password, then sign in at radana.in/studio." },
};

export default function Guide({ page, demo }: { page: GuideKey; demo: boolean }) {
  const key = `radana-guide-${page}`;
  const [hidden, setHidden] = useState(false);
  useEffect(() => { try { if (!demo && localStorage.getItem(key) === "hidden") setHidden(true); } catch { /* storage off */ } }, [demo, key]);
  const t = TIPS[page];
  if (hidden) {
    return <button type="button" className="mb-4 self-start text-xs font-semibold text-navy underline" onClick={() => { setHidden(false); try { localStorage.removeItem(key); } catch { /* storage off */ } }}>Show tips for this screen</button>;
  }
  return (
    <aside aria-label="Tips for this screen" className="mb-5 flex flex-col gap-3 rounded-2xl border border-navy/30 bg-navy-tint p-4 text-sm">
      {t.step !== null && (
        <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs" aria-label="Where this is in a patient's journey">
          {JOURNEY.map((j, i) => (
            <li key={j} className={`flex items-center gap-1.5 ${i === t.step ? "font-bold text-navy-deep" : "text-muted"}`}>
              <span className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] ${i === t.step ? "bg-navy text-white" : i < t.step! ? "bg-teal-tint text-teal-deep" : "bg-white text-muted"}`}>{i + 1}</span>
              {j}{i === t.step && <span className="sr-only"> (this screen)</span>}{i < JOURNEY.length - 1 && <span aria-hidden className="text-mist">→</span>}
            </li>
          ))}
        </ol>
      )}
      <div className="grid gap-3 md:grid-cols-[1.2fr_1.4fr_1.2fr]">
        <div><strong className="block text-ink">On this screen</strong><span className="text-body">{t.here}</span></div>
        <div><strong className="block text-ink">What to do</strong><ul className="list-disc pl-4 text-body">{t.fill.map((f) => <li key={f}>{f}</li>)}</ul></div>
        <div><strong className="block text-ink">What happens next</strong><span className="text-body">{t.next}</span></div>
      </div>
      {!demo && <button type="button" className="self-end text-xs text-muted underline" onClick={() => { setHidden(true); try { localStorage.setItem(key, "hidden"); } catch { /* storage off */ } }}>Hide tips</button>}
    </aside>
  );
}

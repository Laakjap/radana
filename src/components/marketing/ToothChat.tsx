"use client";
// The tooth button at the bottom right of radana.in: answers questions about Radana,
// and takes a clinic's name and number for a call back.
import { useEffect, useRef, useState } from "react";
import { PLANS, inr, CUSTOM_WEBSITE_INR, AI_RECEPTIONIST } from "@/lib/plans";

type Turn = { role: "user" | "assistant"; text: string };

// Used when the AI can't be reached, so the quick questions still get an answer.
const CANNED: Record<string, string> = {
  "What is Radana?": "Radana is software for dental clinics in India: your clinic website, front desk, doctors' notes, billing and an owner view, in one place.",
  "How much does it cost?": `Basic ${inr(PLANS.website.priceInr!)} (website and bookings), Pro ${inr(PLANS.clinic.priceInr!)} (plus reception, doctor and owner logins, 3 chairs, e-bills), Advanced ${inr(PLANS.clinic_pro.priceInr!)} a month (plus AI notes and an AI receptionist with ${AI_RECEPTIONIST.minutes} minutes), before GST. Custom website ${inr(CUSTOM_WEBSITE_INR)} once.`,
  "What can my reception do?": "Book by chair, check patients in, take walk-ins, see website requests, bill (UPI, card, cash, part payments) and send receipts and reminders on WhatsApp.",
  "How do I start?": "Sign up at radana.in/onboard in about 5 minutes. We check every clinic, usually within a working day, then send your logins.",
};
const QUICK = Object.keys(CANNED);

function Tooth({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M10 4c-3.5 0-6 2.7-6 6.5 0 3 1.2 5 2.2 7.3.9 2.2 1.1 5 1.6 7.3.4 1.9 1.3 3 2.4 3 1.4 0 1.9-1.5 2.4-3.8.5-2.4 1.2-4.3 3.4-4.3s2.9 1.9 3.4 4.3c.5 2.3 1 3.8 2.4 3.8 1.1 0 2-1.1 2.4-3 .5-2.3.7-5.1 1.6-7.3 1-2.3 2.2-4.3 2.2-7.3C28 6.7 25.5 4 22 4c-2.4 0-3.8 1.3-6 1.3S12.4 4 10 4z" />
      <path d="M12.5 12.5c.5.6 1.2.9 2 .9M17.5 12.5c.5.6 1.2.9 2 .9" />
    </svg>
  );
}

export default function ToothChat() {
  const [open, setOpen] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([{ role: "assistant", text: "Hi! I can tell you what Radana does, what it costs and how to start. What would you like to know?" }]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [offline, setOffline] = useState(false);
  const [lead, setLead] = useState(false);
  const [l, setL] = useState({ clinic: "", phone: "", note: "", consent: false });
  const [leadMsg, setLeadMsg] = useState("");
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [turns, lead, open]);

  async function ask(q: string) {
    const question = q.trim();
    if (!question || busy) return;
    const next: Turn[] = [...turns, { role: "user", text: question }];
    setTurns(next); setText("");
    if (offline && CANNED[question]) { setTurns([...next, { role: "assistant", text: CANNED[question] }]); return; }
    setBusy(true);
    try {
      const res = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ turns: next.slice(1) }) });
      const j = await res.json().catch(() => ({}));
      if (res.ok) setTurns([...next, { role: "assistant", text: j.reply }]);
      else if (res.status === 503) {
        setOffline(true);
        setTurns([...next, { role: "assistant", text: CANNED[question] ?? "I can't answer that just now. Email hello@radana.in, or leave your number and we'll call you." }]);
      } else setTurns([...next, { role: "assistant", text: j.error || "Something went wrong. Try again." }]);
    } catch {
      setTurns([...next, { role: "assistant", text: "No connection. Try again in a moment." }]);
    }
    setBusy(false);
  }

  async function sendLead(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setLeadMsg("");
    const res = await fetch("/api/chat/lead", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(l) });
    const j = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setLeadMsg(j.error || "Couldn't send. Try again.");
    setLead(false);
    setTurns([...turns, { role: "assistant", text: `Thanks! We'll call or WhatsApp ${l.clinic} soon, usually the same working day.` }]);
  }

  return (
    <>
      {open && (
        <section role="dialog" aria-label="Ask about Radana" className="fixed bottom-24 right-4 z-50 flex max-h-[min(640px,calc(100vh-120px))] w-[calc(100vw-32px)] max-w-[380px] flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-2xl">
          <header className="flex items-center justify-between gap-2 bg-ink px-4 py-3 text-paper">
            <span className="flex items-center gap-2 font-semibold"><Tooth className="h-5 w-5 text-gold-light" />Ask about Radana</span>
            <button aria-label="Close chat" className="px-2 text-mist" onClick={() => setOpen(false)}>✕</button>
          </header>
          <div className="flex flex-1 flex-col gap-2 overflow-y-auto p-3 text-sm" aria-live="polite">
            {turns.map((t, i) => (
              <p key={i} className={`max-w-[88%] whitespace-pre-wrap rounded-2xl px-3 py-2 leading-relaxed ${t.role === "user" ? "self-end bg-navy text-white" : "self-start bg-paper text-ink"}`}>{t.text}</p>
            ))}
            {busy && <p className="self-start rounded-2xl bg-paper px-3 py-2 text-muted">…</p>}
            {turns.length <= 2 && !lead && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {QUICK.map((q) => <button key={q} className="rounded-full border border-line px-3 py-1.5 text-xs font-semibold hover:border-navy" onClick={() => ask(q)}>{q}</button>)}
              </div>
            )}
            {lead && (
              <form onSubmit={sendLead} className="flex flex-col gap-2 rounded-xl border border-line p-3">
                <strong className="text-sm">We&apos;ll call you back</strong>
                <label className="flex flex-col text-xs font-semibold text-body">Clinic name<input required className="field mt-1 py-2" value={l.clinic} onChange={(e) => setL({ ...l, clinic: e.target.value })} /></label>
                <label className="flex flex-col text-xs font-semibold text-body">Mobile<input required inputMode="tel" className="field mt-1 py-2" value={l.phone} onChange={(e) => setL({ ...l, phone: e.target.value })} /></label>
                <label className="flex flex-col text-xs font-semibold text-body">Anything we should know? (optional)<input className="field mt-1 py-2" value={l.note} onChange={(e) => setL({ ...l, note: e.target.value })} /></label>
                <label className="flex items-start gap-2 text-xs text-body"><input type="checkbox" className="mt-0.5" checked={l.consent} onChange={(e) => setL({ ...l, consent: e.target.checked })} />Radana may call or WhatsApp me about Radana.</label>
                {leadMsg && <p role="alert" className="text-xs text-danger-text">{leadMsg}</p>}
                <div className="flex gap-2"><button className="btn-primary flex-1 py-2" disabled={busy}>Send</button><button type="button" className="btn-ghost py-2" onClick={() => setLead(false)}>Cancel</button></div>
              </form>
            )}
            <div ref={end} />
          </div>
          <div className="flex flex-col gap-2 border-t border-line-soft p-3">
            {!lead && <button className="self-start text-xs font-semibold text-navy underline" onClick={() => setLead(true)}>Leave your number for a call back</button>}
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); ask(text); }}>
              <label className="sr-only" htmlFor="chatq">Your question</label>
              <input id="chatq" className="field py-2" placeholder="Ask anything about Radana" value={text} maxLength={500} onChange={(e) => setText(e.target.value)} />
              <button className="btn-primary px-4 py-2" disabled={busy || !text.trim()}>Send</button>
            </form>
            <p className="text-[11px] text-muted">An AI assistant. It can be wrong; prices on this page are final. For patients: please ask your own dentist about treatment.</p>
          </div>
        </section>
      )}
      <button aria-label={open ? "Close chat" : "Ask about Radana"} aria-expanded={open} onClick={() => setOpen(!open)}
        className="fixed bottom-5 right-4 z-50 flex h-14 w-14 items-center justify-center rounded-full bg-ink text-gold-light shadow-xl ring-4 ring-paper transition hover:scale-105">
        {open ? <span className="text-xl text-paper">✕</span> : <Tooth className="h-8 w-8" />}
      </button>
    </>
  );
}

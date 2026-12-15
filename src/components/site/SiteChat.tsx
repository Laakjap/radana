"use client";
// "Ask us" on a clinic website: a small AI chat that answers from the website and opens
// the normal booking form when the patient wants a visit.
import { useEffect, useRef, useState } from "react";
import BookingForm from "./BookingForm";
import { onAccent } from "@/lib/color";
import type { BookingMode, Service } from "@/lib/types";

type Turn = { role: "user" | "assistant"; text: string };

export default function SiteChat(p: { siteKey: string; clinicName: string; accent: string; phone: string; whatsapp: string; mode: BookingMode; services: Service[]; branches: string[] }) {
  const [open, setOpen] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [booking, setBooking] = useState(false);
  const [offline, setOffline] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const fg = onAccent(p.accent);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [turns, booking, open]);

  async function send(text: string) {
    const q = text.trim();
    if (!q || busy) return;
    const next = [...turns, { role: "user" as const, text: q }];
    setTurns(next); setInput(""); setBusy(true);
    try {
      const res = await fetch(`/api/sites/${encodeURIComponent(p.siteKey)}/chat`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ turns: next }) });
      const j = await res.json().catch(() => ({}));
      if (res.status === 503) { setOffline(true); setTurns([...next, { role: "assistant", text: "Our chat is resting right now. You can book a visit below, or call us." }]); setBooking(true); return; }
      if (!res.ok) { setTurns([...next, { role: "assistant", text: j.error || "Sorry, something went wrong. Please call or book a visit." }]); return; }
      setTurns([...next, { role: "assistant", text: j.reply }]);
      if (j.book) setBooking(true);
    } finally { setBusy(false); }
  }

  if (!open) {
    return (
      <button onClick={() => setOpen(true)} className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-full px-5 py-3 text-[15px] font-semibold shadow-[0_12px_30px_-8px_rgba(0,0,0,0.45)]" style={{ background: p.accent, color: fg }} aria-label={`Ask ${p.clinicName} a question`}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden><path d="M4 5h16v11H9l-5 4V5Z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /></svg>
        Ask us
      </button>
    );
  }
  return (
    <div className="fixed bottom-4 right-4 z-50 flex max-h-[80vh] w-[calc(100vw-2rem)] max-w-[380px] flex-col overflow-hidden rounded-2xl border border-black/10 bg-white text-[#1B2328] shadow-[0_24px_60px_-12px_rgba(0,0,0,0.45)]" role="dialog" aria-label={`Chat with ${p.clinicName}`}>
      <div className="flex items-center justify-between px-4 py-3" style={{ background: p.accent, color: fg }}>
        <div><p className="text-[15px] font-semibold leading-tight">{p.clinicName}</p><p className="text-xs opacity-80">AI assistant · answers from our website</p></div>
        <button onClick={() => setOpen(false)} className="rounded-full px-2 text-xl leading-none" aria-label="Close chat">×</button>
      </div>
      <div className="flex-1 space-y-3 overflow-y-auto p-4 text-[14px]" aria-live="polite">
        <p className="rounded-xl bg-[#F3F5F7] px-3 py-2">Hello! Ask about timings, doctors, treatments or how to reach us. Please don&apos;t share health details here; the doctor will go through them at your visit.</p>
        {turns.length === 0 && (
          <div className="flex flex-wrap gap-2">
            {["What are your timings?", "Do you do root canals?", "Where are you?", "I want to book a visit"].map((s) => (
              <button key={s} onClick={() => send(s)} className="rounded-full border border-black/15 px-3 py-1.5 text-[13px]">{s}</button>
            ))}
          </div>
        )}
        {turns.map((t, i) => (
          <div key={i} className={t.role === "user" ? "flex justify-end" : ""}>
            <p className={`max-w-[88%] whitespace-pre-wrap rounded-xl px-3 py-2 ${t.role === "user" ? "text-right" : "bg-[#F3F5F7]"}`} style={t.role === "user" ? { background: p.accent, color: fg } : undefined}>{t.text}</p>
          </div>
        ))}
        {busy && <p className="text-[13px] text-black/50">Typing…</p>}
        {booking && (
          <div className="rounded-xl border border-black/10 p-3">
            <BookingForm siteKey={p.siteKey} mode={p.mode} phone={p.phone} whatsapp={p.whatsapp} clinicName={p.clinicName} services={p.services} accent={p.accent} branches={p.branches} />
          </div>
        )}
        <div ref={end} />
      </div>
      <div className="border-t border-black/10 p-3">
        {!booking && <button onClick={() => setBooking(true)} className="mb-2 w-full rounded-xl px-3 py-2 text-[14px] font-semibold" style={{ background: p.accent, color: fg }}>Book a visit</button>}
        {!offline && (
          <form onSubmit={(e) => { e.preventDefault(); void send(input); }} className="flex gap-2">
            <label htmlFor="sitechat-msg" className="sr-only">Your question</label>
            <input id="sitechat-msg" value={input} onChange={(e) => setInput(e.target.value)} maxLength={600} className="flex-1 rounded-xl border border-black/15 px-3 py-2 text-[14px]" placeholder="Type your question…" autoComplete="off" />
            <button disabled={busy || !input.trim()} className="rounded-xl px-3 py-2 text-[14px] font-semibold disabled:opacity-50" style={{ background: p.accent, color: fg }}>Send</button>
          </form>
        )}
        <p className="mt-2 text-[11px] text-black/45">AI can make mistakes. For an emergency, call {p.phone || "the clinic"}{" "}or 108.</p>
      </div>
    </div>
  );
}

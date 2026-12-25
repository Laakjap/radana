"use client";
import { useState } from "react";
import { call } from "@/components/clinic/api";

const TIMES = ["Any time", "Morning (10 to 1)", "Afternoon (1 to 5)", "Evening (5 to 8)"];

export default function BookDemo() {
  const [f, setF] = useState({ clinic: "", phone: "", when: TIMES[0], consent: false });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState(false);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr("");
    // Saved as a lead: Ops → Leads, plus an email to Ops.
    const r = await call("/api/chat/lead", "POST", { clinic: f.clinic, phone: f.phone, consent: f.consent, note: `Wants a 15-minute demo. Best time: ${f.when}` });
    setBusy(false);
    if (r.ok) setDone(true); else setErr(r.error);
  }

  if (done) return <p role="status" className="rounded-2xl bg-teal-tint p-5 font-semibold text-teal-deep">Thanks, we have your request. We&apos;ll call or WhatsApp you to fix a time.</p>;
  return (
    <form onSubmit={send} className="card flex flex-col gap-4 p-6">
      <div><label className="label" htmlFor="clinic">Clinic name</label><input id="clinic" required maxLength={80} autoComplete="organization" className="field" value={f.clinic} onChange={(e) => setF({ ...f, clinic: e.target.value })} /></div>
      <div><label className="label" htmlFor="phone">Mobile number</label><input id="phone" required type="tel" autoComplete="tel" placeholder="10 digits" className="field" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></div>
      <div><label className="label" htmlFor="when">Best time to call</label><select id="when" className="field" value={f.when} onChange={(e) => setF({ ...f, when: e.target.value })}>{TIMES.map((t) => <option key={t}>{t}</option>)}</select></div>
      <label className="flex items-start gap-2 text-sm text-body"><input type="checkbox" className="mt-1" checked={f.consent} onChange={(e) => setF({ ...f, consent: e.target.checked })} />Radana may call or WhatsApp me about Radana.</label>
      {err && <p role="alert" className="rounded-xl bg-danger-tint p-3 text-sm text-danger-text">{err}</p>}
      <button className="btn-primary py-3 text-base" disabled={busy}>{busy ? "Sending…" : "Book my demo"}</button>
    </form>
  );
}

"use client";
import { useState } from "react";

export default function ReviewReply({ token, approved }: { token: string; approved: boolean }) {
  const [text, setText] = useState("");
  const [done, setDone] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  async function send(approve: boolean) {
    setBusy(true); setErr("");
    const res = await fetch(`/api/custom-review/${token}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ approve, text }) });
    setBusy(false);
    if (!res.ok) return setErr((await res.json().catch(() => ({}))).error || "Couldn't send. Try again.");
    setDone(approve ? "Thank you. We'll put it live and let you know." : "Thank you. We'll make the changes and send you the next version.");
    setText("");
  }
  return (
    <section className="card flex flex-col gap-3 p-5">
      <h1 className="font-serif text-2xl">How does it look?</h1>
      {approved && <p className="rounded-xl bg-[#E4EEE6] p-3 text-sm text-[#24563A]">You approved this design.</p>}
      <label className="flex flex-col"><span className="label">What would you like changed? Be specific: section, words, colours, photos.</span>
        <textarea className="field min-h-[140px]" value={text} maxLength={2000} onChange={(e) => setText(e.target.value)} /></label>
      {err && <p role="alert" className="text-sm text-danger-text">{err}</p>}
      {done && <p className="text-sm text-navy-deep">{done}</p>}
      <button className="btn-ghost" disabled={busy || !text.trim()} onClick={() => send(false)}>Ask for these changes</button>
      <button className="btn-primary" disabled={busy} onClick={() => send(true)}>Approve this design</button>
      <p className="text-xs text-muted">Your package includes 3 rounds of changes. Each list of changes you send counts as one round.</p>
    </section>
  );
}

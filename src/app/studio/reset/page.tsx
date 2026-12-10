"use client";
import { useState } from "react";
import { MiniHeader } from "@/components/marketing/Brand";

export default function Reset() {
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    const res = await fetch("/api/studio/reset", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) });
    const b = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setErr(b.error || "Try again.");
    setMsg(b.message);
  }
  return (
    <main className="min-h-screen bg-paper">
      <MiniHeader />
      <div className="mx-auto flex max-w-md flex-col items-center gap-5 px-6 py-16 text-center">
        <h1 className="font-serif text-3xl">Forgot your password?</h1>
        {msg ? (
          <p className="text-body">{msg}</p>
        ) : (
          <form onSubmit={submit} className="card flex w-full flex-col gap-4 p-7 text-left">
            <label className="label" htmlFor="email">Your Studio email</label>
            <input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="field" />
            {err && <p role="alert" className="text-sm text-danger-text">{err}</p>}
            <button disabled={busy || !email} className="btn-primary py-3">{busy ? "Sending…" : "Email me a link"}</button>
          </form>
        )}
      </div>
    </main>
  );
}

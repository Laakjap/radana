"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

export default function SignIn() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    const res = await fetch("/api/studio/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password: pw }) });
    const body = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setErr(body.error || "Couldn't sign in.");
    router.replace(body.next || "/studio/choose");
  }
  return (
    <form onSubmit={submit} className="card flex w-full max-w-sm flex-col gap-4 p-7 text-left">
      <label className="label" htmlFor="email">Email</label>
      <input id="email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} className="field" />
      <label className="label" htmlFor="pw">Password</label>
      <input id="pw" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} className="field" />
      {err && <p role="alert" className="text-sm text-danger-text">{err}</p>}
      <button disabled={busy || !email || !pw} className="btn-primary py-3">{busy ? "Signing in…" : "Sign in"}</button>
      <a href="/studio/reset" className="text-center text-sm">Forgot your password?</a>
    </form>
  );
}

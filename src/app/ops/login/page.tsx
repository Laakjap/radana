"use client";
import { Logo } from "@/components/marketing/Brand";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

function LoginForm() {
  const router = useRouter();
  const next = useSearchParams().get("next") || "/ops";
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [code, setCode] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    let res: Response;
    try {
      res = await fetch("/api/ops/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password: pw, code }) });
    } catch {
      setBusy(false);
      return setErr("Couldn't reach the server. Check your connection and try again.");
    }
    setBusy(false);
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      return setErr(body?.error || `Sign-in failed on the server (error ${res.status}). Check the Vercel logs.`);
    }
    router.replace(next.startsWith("/ops") ? next : "/ops");
  }
  return (
    <form onSubmit={submit} className="card flex w-full max-w-sm flex-col gap-4 p-7">
      <div className="flex items-center gap-2"><Logo size={28} href={null} /><span className="pill bg-gold-light text-ink-deep">OPS</span></div>
      <label className="label" htmlFor="email">Email</label>
      <input id="email" type="email" autoComplete="username" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} className="field" />
      <label className="label" htmlFor="pw">Password</label>
      <input id="pw" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} className="field" />
      <label className="label" htmlFor="code">Authenticator code</label>
      <input id="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} placeholder="6 digits" value={code} onChange={(e) => setCode(e.target.value)} className="field" />
      {err && <p className="text-sm text-danger-text">{err}</p>}
      <button disabled={busy || !email || !pw || !code} className="btn-primary py-3">{busy ? "Signing in…" : "Sign in"}</button>
    </form>
  );
}

export default function OpsLogin() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-ink-deep px-6">
      <Suspense fallback={null}><LoginForm /></Suspense>
    </main>
  );
}

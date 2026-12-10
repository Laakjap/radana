"use client";
import { useEffect, useState } from "react";
import { MiniHeader } from "@/components/marketing/Brand";

// Setup and reset links look like /studio/setup#<token>. The token sits after
// "#", so browsers never send it to the server in the address or Referer.
export default function Setup() {
  const [token, setToken] = useState("");
  const [state, setState] = useState<"checking" | "ok" | "bad" | "done">("checking");
  const [purpose, setPurpose] = useState<"setup" | "reset" | null>(null);
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const t = window.location.hash.slice(1);
    history.replaceState(null, "", window.location.pathname);
    setToken(t);
    if (!t) return setState("bad");
    fetch("/api/studio/password", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: t }) })
      .then((r) => r.json())
      .then((b) => { setPurpose(b.purpose); setState(b.ok ? "ok" : "bad"); })
      .catch(() => setState("bad"));
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pw !== pw2) return setErr("The two passwords don't match.");
    setBusy(true);
    setErr("");
    const res = await fetch("/api/studio/password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, password: pw }) });
    setBusy(false);
    if (!res.ok) {
      const b = await res.json().catch(() => ({}));
      if (res.status === 410) return setState("bad");
      return setErr(b.error || "Couldn't save the password.");
    }
    setState("done");
  }

  return (
    <main className="min-h-screen bg-paper">
      <MiniHeader />
      <div className="mx-auto flex max-w-md flex-col items-center gap-5 px-6 py-16 text-center">
        {state === "checking" && <p className="text-body">Checking your link…</p>}
        {state === "bad" && (
          <>
            <h1 className="font-serif text-3xl">This link has expired</h1>
            <p className="text-body">This link has expired. Ask Radana for a new one, or <a href="/studio/reset">get a password reset link</a> if you&apos;ve signed in before.</p>
          </>
        )}
        {state === "done" && (
          <>
            <h1 className="font-serif text-3xl">Password saved</h1>
            <p className="text-body">You can sign in to Studio now.</p>
            <a href="/studio" className="btn-primary">Sign in</a>
          </>
        )}
        {state === "ok" && (
          <>
            <h1 className="font-serif text-3xl">{purpose === "reset" ? "Choose a new password" : "Set your Studio password"}</h1>
            <form onSubmit={submit} className="card flex w-full flex-col gap-4 p-7 text-left">
              <label className="label" htmlFor="pw">New password (at least 10 characters)</label>
              <input id="pw" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} className="field" />
              <label className="label" htmlFor="pw2">Type it again</label>
              <input id="pw2" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} className="field" />
              {err && <p role="alert" className="text-sm text-danger-text">{err}</p>}
              <button disabled={busy || pw.length < 10} className="btn-primary py-3">{busy ? "Saving…" : "Save password"}</button>
            </form>
          </>
        )}
      </div>
    </main>
  );
}

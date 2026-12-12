"use client";
// Ops → Settings → System check: one click after every deploy or SQL change.
import { useState } from "react";

type Check = { name: string; ok: boolean; detail: string; required: boolean };

export default function SystemCheck() {
  const [r, setR] = useState<{ checks: Check[]; ok: boolean; ms: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function run() {
    setBusy(true); setErr("");
    try {
      const res = await fetch("/api/ops/health", { cache: "no-store" });
      if (!res.ok) throw new Error(`The check itself failed (${res.status}).`);
      setR(await res.json());
    } catch (e) { setErr((e as Error).message || "The check didn't answer. The database may be down."); }
    setBusy(false);
  }
  return (
    <section className="card flex flex-col gap-3 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif text-xl">System check</h2>
          <p className="text-sm text-muted">Run after every deploy and every SQL change. Checks database speed, every table and column, login roles, stuck queries and keys.</p>
        </div>
        <button className="btn-primary" disabled={busy} onClick={run}>{busy ? "Checking…" : "Run check"}</button>
      </div>
      {err && <p role="alert" className="rounded-xl bg-danger-tint p-3 text-sm text-danger-text">{err}</p>}
      {r && (
        <>
          <p className={`rounded-xl p-3 text-sm font-semibold ${r.ok ? "bg-[#E4EEE6] text-[#24563A]" : "bg-danger-tint text-danger-text"}`}>{r.ok ? `All required checks pass (${r.ms} ms).` : "Something needs fixing before clinics use Radana."}</p>
          <ul className="flex flex-col text-sm">
            {r.checks.map((c) => (
              <li key={c.name} className="flex flex-wrap justify-between gap-2 border-t border-line-soft py-2">
                <span className="font-semibold">{c.ok ? "✓" : c.required ? "✕" : "–"} {c.name}</span>
                <span className={c.ok ? "text-body" : c.required ? "text-danger-text" : "text-gold-text"}>{c.detail}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

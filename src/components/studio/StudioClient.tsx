"use client";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import SiteEditor from "@/components/site/SiteEditor";
import { MiniHeader } from "@/components/marketing/Brand";
import type { SiteContent } from "@/lib/types";

type B = { id: string; at: string; name: string; phone: string; need: string; when: string; status: string };

export default function StudioClient(p: {
  initialTab?: "site" | "requests";
  clinicName: string;
  canSwitch: boolean;
  draft: SiteContent;
  previewUrl: string;
  liveUrl: string | null;
  address: string;
  pendingReview: boolean;
  lastPublished: string | null;
  carePlan: "none" | "basic" | "growth";
  clinicHref?: string | null;
  /** Inside the clinic sidebar (Pro and Advanced): no top bar of its own. */
  embedded?: boolean;
  bookings: B[];
}) {
  const [tab, setTab] = useState<"site" | "requests">(p.initialTab ?? "site");
  const [pending, setPending] = useState(p.pendingReview);
  const [msg, setMsg] = useState("");
  const [rows, setRows] = useState(p.bookings);
  const router = useRouter();
  const [refreshing, setRefreshing] = useState(false);
  const [checkedAt, setCheckedAt] = useState(() => new Date());
  useEffect(() => {
    setRows(p.bookings);
    setRefreshing(false);
    setCheckedAt(new Date());
  }, [p.bookings]);
  function refresh() {
    setRefreshing(true);
    router.refresh();
  }
  // New requests show up on their own every minute while this tab is open.
  useEffect(() => {
    if (tab !== "requests") return;
    const t = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, 60_000);
    return () => clearInterval(t);
  }, [tab, router]);

  async function setStatus(id: string, status: string) {
    const res = await fetch(`/api/studio/bookings/${encodeURIComponent(id)}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }) });
    if (!res.ok) return setMsg((await res.json()).error);
    setMsg("");
    setRows((r) => r.map((b) => (b.id === id ? { ...b, status } : b)));
  }
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setMsg("");
    const res = await fetch(`/api/studio/submit`, { method: "POST" });
    setBusy(false);
    if (!res.ok) return setMsg((await res.json()).error);
    setPending(true);
  }

  const upgrade = !p.clinicHref && !p.embedded && (
    <div className="card flex flex-wrap items-center justify-between gap-3 border-navy bg-navy-tint p-5">
      <div className="flex flex-col gap-1 text-sm">
        <strong className="text-base text-ink">Want walk-ins, a chair calendar, bills and doctor notes too?</strong>
        <span className="text-body">That is Radana Pro: reception, doctor and owner logins for your clinic, {"₹"}5,999 a month. Your website stays as it is.</span>
      </div>
      <a href="mailto:hello@radana.in?subject=Move%20my%20clinic%20to%20Radana%20Pro" className="btn-primary no-underline">Ask Radana to switch it on</a>
    </div>
  );

  const body = (
      <div className={`mx-auto flex flex-col gap-5 ${p.embedded ? "w-full" : "max-w-7xl px-6 py-6"}`}>
        {upgrade}
        <div className="card flex flex-wrap items-center justify-between gap-4 p-5">
          <div className="flex flex-col gap-1 text-sm">
            <span className="text-xl font-semibold">{p.clinicName}</span>
            <span className="text-muted">
              <span>{p.address}</span> · {p.liveUrl ? "live" : "not live yet"}
              {p.lastPublished && ` · last published ${new Date(p.lastPublished).toLocaleDateString("en-IN")}`}
            </span>
            {pending && <span className="font-semibold text-gold-text">Your changes are with the Radana team for a quick review before going live.</span>}
            {p.carePlan === "basic" && <span className="text-navy-deep">Basic care plan: hosting, SSL and edits on request.</span>}
            {p.carePlan === "growth" && <span className="text-navy-deep">Growth care plan: we also check your SEO every month and send you a report.</span>}
          </div>
          <div className="flex flex-wrap gap-2">
            {p.liveUrl && <a href={p.liveUrl} target="_blank" rel="noopener" className="btn-ghost">View live site ↗</a>}
            <a href={p.previewUrl} target="_blank" rel="noopener" className="btn-ghost">Preview draft ↗</a>
            <button onClick={submit} disabled={busy || pending} className="btn-primary">{pending ? "Submitted" : busy ? "Sending…" : p.liveUrl ? "Submit changes" : "Generate and submit"}</button>
          </div>
        </div>
        {msg && <p className="rounded-xl bg-danger-tint p-3 text-sm text-danger-text">{msg}</p>}

        <div className="flex gap-2" role="tablist">
          {([["site", "Website"], ["requests", `Booking requests (${rows.filter((b) => b.status === "new").length} new)`]] as const).map(([k, l]) => (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`rounded-full border px-4 py-2 text-sm font-semibold ${tab === k ? "border-navy bg-navy text-white" : "border-line bg-white"}`}>{l}</button>
          ))}
        </div>

        {tab === "site" ? (
          <SiteEditor initial={p.draft} saveUrl="/api/studio/site" uploadUrl="/api/studio/media" aiUrl="/api/studio/ai-write" previewUrl={p.previewUrl} audience="clinic" onSaved={() => setPending(false)} />
        ) : (
          <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted">
            <span>Checked at {checkedAt.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}. Updates every minute while this page is open.</span>
            <button type="button" onClick={refresh} disabled={refreshing} className="btn-ghost">{refreshing ? "Refreshing…" : "Refresh"}</button>
          </div>
          <div className="card overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead><tr className="border-b border-line-soft text-left text-xs font-bold text-muted"><th className="p-4">WHEN</th><th className="p-4">PATIENT</th><th className="p-4">NEEDS</th><th className="p-4">PREFERRED TIME</th><th className="p-4">STATUS</th></tr></thead>
              <tbody>
                {rows.length === 0 && <tr><td colSpan={5} className="p-6 text-muted">No requests yet. They appear here when patients use the form on your website.</td></tr>}
                {rows.map((b) => (
                  <tr key={b.id} className="border-b border-paper">
                    <td className="p-4 text-muted">{new Date(b.at).toLocaleString("en-IN")}</td>
                    <td className="p-4"><strong>{b.name}</strong><div className="flex gap-3"><a href={`tel:${b.phone}`}>{b.phone}</a><a href={`https://wa.me/${b.phone.replace(/\D/g, "")}`} target="_blank" rel="noopener">WhatsApp</a></div></td>
                    <td className="p-4">{b.need}</td>
                    <td className="p-4">{b.when || "—"}</td>
                    <td className="p-4">
                      <select aria-label="Status" value={b.status} onChange={(e) => setStatus(b.id, e.target.value)} className="field py-1.5">
                        {["new", "contacted", "booked", "closed"].map((s) => <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>)}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </div>
        )}
      </div>
  );

  if (p.embedded) return body;
  return (
    <main className="min-h-screen bg-paper">
      <MiniHeader
        right={
          <span className="flex items-center gap-3">
            <span className="hidden sm:inline">Studio · {p.clinicName}</span>
            {p.clinicHref && <a href={p.clinicHref} className="text-sm">Clinic</a>}
            {p.canSwitch && <a href="/studio/choose" className="text-sm">Switch clinic</a>}
            <form action="/api/studio/logout" method="post"><button className="text-sm">Sign out</button></form>
          </span>
        }
      />
      {body}
    </main>
  );
}

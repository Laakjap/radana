"use client";
// Ops "Build with AI": chat on the left, the chosen version on the right.
import { useState } from "react";
import { useRouter } from "next/navigation";

type Msg = { who: "ops" | "ai" | "clinic"; text: string; at: string; version?: number };
async function post(tenantId: string, body: Record<string, unknown>) {
  const res = await fetch(`/api/ops/build/${tenantId}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await res.json().catch(() => ({}));
  return res.ok ? { ok: true as const, data: j } : { ok: false as const, error: j.error || "Something went wrong.", status: res.status };
}

export function StartForm({ tenantId }: { tenantId: string }) {
  const router = useRouter();
  const [brief, setBrief] = useState("");
  const [err, setErr] = useState("");
  return (
    <form className="flex flex-col gap-3" onSubmit={async (e) => { e.preventDefault(); const r = await post(tenantId, { action: "start", brief }); if (!r.ok) return setErr(r.error); router.refresh(); }}>
      <label className="flex flex-col"><span className="label">The clinic&apos;s brief: the feel, colours, sites they like, sections, languages</span>
        <textarea required className="field min-h-[140px]" value={brief} onChange={(e) => setBrief(e.target.value)} placeholder="Family clinic, calm and modern, green and gold, not like a hospital. Big photos. Kannada and English headings…" /></label>
      {err && <p role="alert" className="text-sm text-danger-text">{err}</p>}
      <button className="btn-primary self-start">Start (₹15,000 package)</button>
    </form>
  );
}

export default function BuildClient(p: {
  tenantId: string; messages: Msg[]; versions: number[]; published: number | null; status: string;
  roundsUsed: number; roundsIncluded: number; extraRounds: number; liveUrl: string | null;
}) {
  const router = useRouter();
  const latest = p.versions[p.versions.length - 1] ?? null;
  const [shown, setShown] = useState<number | null>(latest);
  const [text, setText] = useState("");
  const [extra, setExtra] = useState(false);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  const [phone, setPhone] = useState(false);
  const left = p.roundsIncluded + p.extraRounds - p.roundsUsed;

  async function act(label: string, body: Record<string, unknown>, after?: (d: Record<string, unknown>) => void) {
    setBusy(label); setErr(""); setNote("");
    const r = await post(p.tenantId, body);
    setBusy("");
    if (!r.ok) return setErr(r.error);
    after?.(r.data);
    router.refresh();
  }
  return (
    <div className="flex flex-col gap-4 xl:flex-row xl:items-stretch">
      <section className="card flex w-full flex-col gap-3 p-4 xl:w-[420px] xl:shrink-0">
        <div className="flex flex-wrap gap-2 text-xs">
          <span className="pill bg-[#E4EEE6] text-[#24563A]">₹15,000 package</span>
          <span className={`pill ${left > 0 ? "bg-gold-tint text-gold-text" : "bg-danger-tint text-danger-text"}`}>Changes used: {p.roundsUsed} of {p.roundsIncluded + p.extraRounds}{p.extraRounds ? ` (${p.extraRounds} extra)` : ""}</span>
          <span className="pill bg-navy-tint uppercase text-navy-deep">{p.status}</span>
        </div>
        <div className="flex max-h-[520px] flex-col gap-2 overflow-y-auto">
          {p.messages.map((m, i) => (
            <div key={i} className={`max-w-[90%] rounded-xl px-3 py-2 text-sm ${m.who === "ops" ? "self-end bg-ink text-white" : m.who === "clinic" ? "bg-navy-tint text-ink" : "bg-paper text-ink"}`}>
              <span className="block text-[11px] font-bold opacity-70">{m.who === "ops" ? "You" : m.who === "clinic" ? "Clinic, via review link" : "Radana AI"}</span>
              {m.text}
            </div>
          ))}
          {p.messages.length === 0 && <p className="text-sm text-muted">Press Build for the first design. It takes a minute or two.</p>}
        </div>
        <label className="flex flex-col"><span className="label">{latest ? "What to change" : "Anything to add to the brief (optional)"}</span>
          <textarea className="field min-h-[90px]" value={text} onChange={(e) => setText(e.target.value)} /></label>
        {latest && left <= 0 && <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={extra} onChange={(e) => setExtra(e.target.checked)} />Extra round, ₹2,500, billed to the clinic</label>}
        <button className="btn-primary" disabled={!!busy || (!!latest && !text.trim())} onClick={() => act("build", { action: "build", request: text, extraRound: extra }, (d) => { setText(""); setExtra(false); setShown(Number(d.version)); if ((d.warnings as string[])?.length) setErr(`Wording to fix before publishing: ${(d.warnings as string[]).join(", ")}`); })}>
          {busy === "build" ? "Building… (about a minute)" : latest ? "Build next version" : "Build first design"}
        </button>
        {err && <p role="alert" className="text-sm text-danger-text">{err}</p>}
        {note && <p className="break-all rounded-xl bg-navy-tint p-3 text-sm text-navy-deep">{note}</p>}
      </section>

      <section className="card flex min-h-[600px] min-w-0 flex-1 flex-col gap-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {p.versions.map((n) => (
              <button key={n} onClick={() => setShown(n)} className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${shown === n ? "border-2 border-navy bg-navy-tint text-navy-deep" : "border border-line bg-white"}`}>v{n}{p.published === n ? " · live" : ""}</button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <button className="btn-ghost px-3 py-1.5" onClick={() => setPhone(!phone)}>{phone ? "Desktop" : "Phone"}</button>
            {latest && <button className="btn-ghost px-3 py-1.5" disabled={!!busy} onClick={() => act("review", { action: "review" }, (d) => { setNote(`Send this to the clinic on WhatsApp: ${d.url}`); navigator.clipboard?.writeText(String(d.url)); })}>Review link for clinic</button>}
            {shown && <button className="btn-primary px-3 py-1.5" disabled={!!busy} onClick={() => confirm(`Publish v${shown} to the clinic's website?`) && act("publish", { action: "publish", version: shown })}>Publish v{shown}</button>}
            {p.published && <button className="btn-danger px-3 py-1.5" disabled={!!busy} onClick={() => confirm("Take the custom design down? The standard site shows again.") && act("unpublish", { action: "unpublish" })}>Take down</button>}
            {p.liveUrl && <a className="btn-ghost px-3 py-1.5" href={p.liveUrl} target="_blank" rel="noopener">Live site ↗</a>}
          </div>
        </div>
        {shown ? (
          <div className="flex flex-1 justify-center overflow-hidden rounded-xl border border-line bg-paper-soft">
            <iframe key={`${shown}-${phone}`} title={`Version ${shown}`} src={`/ops/build/${p.tenantId}/view/${shown}`} className="h-full min-h-[560px] bg-white" style={{ width: phone ? 390 : "100%" }} />
          </div>
        ) : <p className="text-sm text-muted">No version yet.</p>}
      </section>
    </div>
  );
}

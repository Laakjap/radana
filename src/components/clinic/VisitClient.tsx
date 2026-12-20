"use client";
// The doctor's in-chair screen: AI notes, visit notes, teeth, treatment done, plan, next visit, send to reception.
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { call } from "./api";
import Recorder from "./Recorder";
import RxPanel from "./RxPanel";
import type { RxLine } from "@/lib/clinic/types";

type Notes = { complaint: string; findings: string; xray: string; diagnosis: string; doneToday: string; medicines: string; advice: string };
type Tooth = { tooth: string; note: string };
type Item = { priceItemId: string; name: string; rupees: string; qty: number; tooth: string };
type Price = { id: string; name: string; category: string; rupees: string };
type NV = { inDays: number; minutes: number; withSameDoctor: boolean; reason: string } | null;

const LABELS: [keyof Notes, string, number][] = [
  ["complaint", "Complaint", 2], ["findings", "Findings", 3], ["xray", "X-ray / investigations", 2], ["diagnosis", "Diagnosis", 2],
  ["doneToday", "Done today", 3], ["medicines", "Medicines", 2], ["advice", "Advice", 2],
];

export default function VisitClient(p: {
  visitId: string; signed: boolean; aiOn: boolean; aiLeft: number; aiLimit: number; transcriptChars: number;
  notes: Notes; teeth: Tooth[]; items: Item[]; plan: string; nextVisit: NV; deskNote: string; prices: Price[]; isOwner?: boolean;
  rx?: { on: boolean; lines: RxLine[]; alerts: string; templates: { id: string; name: string; lines: RxLine[]; advice: string }[]; medicines: string[]; doctor: { name: string; qualifications: string; regNo: string } | null; defaultName: string; printHref: string | null; whatsappHref: string | null };
}) {
  const router = useRouter();
  const [notes, setNotes] = useState<Notes>(p.notes);
  const [teeth, setTeeth] = useState<Tooth[]>(p.teeth);
  const [items, setItems] = useState<Item[]>(p.items);
  const [rx, setRx] = useState<RxLine[]>(p.rx?.lines ?? []);
  const rxOn = !!p.rx?.on;
  const [plan, setPlan] = useState(p.plan);
  const [nv, setNv] = useState<NV>(p.nextVisit);
  const [deskNote, setDeskNote] = useState(p.deskNote);
  const [heard, setHeard] = useState(p.transcriptChars);
  const [suggested, setSuggested] = useState<{ priceItemId: string; name: string }[]>([]);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [newTooth, setNewTooth] = useState({ tooth: "", note: "" });
  const [pick, setPick] = useState("");
  const dirty = useRef(false);
  const ro = p.signed;

  const body = () => ({
    notes, teeth, plan, deskNote, nextVisit: nv, ...(rxOn ? { rx: rx.filter((l) => l.medicine.trim()) } : {}),
    items: items.map((i) => ({ priceItemId: i.priceItemId, qty: i.qty, tooth: i.tooth })),
  });
  async function save(send = false) {
    setBusy(true); setErr(""); setMsg("");
    const r = await call(`/api/studio/clinic/visits/${p.visitId}`, "PATCH", { ...body(), send });
    setBusy(false);
    if (!r.ok) return setErr(r.error);
    dirty.current = false;
    if (send) { router.push("/studio/doctor"); router.refresh(); return; }
    setMsg("Draft saved.");
  }
  async function draft() {
    setBusy(true); setErr(""); setMsg("Writing the notes from the recording…");
    if (dirty.current) await call(`/api/studio/clinic/visits/${p.visitId}`, "PATCH", body());
    const r = await call(`/api/studio/clinic/visits/${p.visitId}/draft`, "POST", {});
    setBusy(false);
    if (!r.ok) { setMsg(""); return setErr(r.error); }
    setNotes(r.data.notes as Notes);
    setTeeth(r.data.teeth as Tooth[]);
    setSuggested(r.data.suggested as { priceItemId: string; name: string }[]);
    setMsg("Draft ready. Check every line before signing; AI can mishear.");
  }
  function addItem(id: string, tooth = "") {
    const pr = p.prices.find((x) => x.id === id);
    if (!pr) return;
    dirty.current = true;
    setItems([...items, { priceItemId: pr.id, name: pr.name, rupees: pr.rupees, qty: 1, tooth }]);
    setSuggested(suggested.filter((s) => s.priceItemId !== id));
  }
  const set = <K extends keyof Notes>(k: K, v: string) => { dirty.current = true; setNotes({ ...notes, [k]: v }); };

  return (
    <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
      <div className="flex min-w-0 flex-1 flex-col gap-5">
        {!ro && (
          <section className="rounded-2xl bg-ink p-5 text-paper">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-serif text-xl">AI notes</h2>
              {p.aiOn && <span className="pill bg-ink-soft text-mist">{p.aiLeft} of {p.aiLimit} left this month</span>}
            </div>
            {p.aiOn ? (
              <>
                <p className="mb-3 text-sm leading-relaxed text-mist">Talk as you normally do, in Kannada, Hindi or English. The notes below fill in when you stop. Nothing is saved until you sign.</p>
                <Recorder visitId={p.visitId} disabled={busy} onPiece={(n) => setHeard(n)} onStop={draft} />
                {heard > 0 && <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-mist">Heard so far: about {Math.max(1, Math.round(heard / 6))} words. <button className="underline" disabled={busy} onClick={draft}>Draft notes now</button></div>}
              </>
            ) : <p className="text-sm text-mist">AI notes aren&apos;t switched on for Radana yet. Type the notes below; everything else works the same.</p>}
          </section>
        )}

        <section className="card flex flex-col gap-3 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">Visit notes</h2>
            {ro ? <span className="pill bg-[#E4EEE6] text-[#24563A]">Signed</span> : <span className="text-xs text-muted">Only doctors and the owner can read these.</span>}
          </div>
          {LABELS.filter(([k]) => !(rxOn && k === "medicines" && !notes.medicines.trim())).map(([k, label, rows]) => (
            <label key={k} className="grid gap-1 sm:grid-cols-[150px_1fr] sm:gap-3">
              <span className="pt-2 text-sm font-semibold text-body">{label}</span>
              <textarea readOnly={ro} rows={rows} className="field" value={notes[k]} onChange={(e) => set(k, e.target.value)} />
            </label>
          ))}
          <div className="flex flex-wrap items-center gap-2 border-t border-line-soft pt-3 text-sm">
            <span className="font-semibold text-body">Teeth</span>
            {teeth.map((t, i) => (
              <span key={t.tooth + i} className="pill gap-1 bg-navy-tint py-1.5 text-[12px] text-navy-deep">
                {t.tooth}{t.note ? ` · ${t.note}` : ""}
                {!ro && <button aria-label={`Remove tooth ${t.tooth}`} className="ml-1" onClick={() => { dirty.current = true; setTeeth(teeth.filter((_, j) => j !== i)); }}>✕</button>}
              </span>
            ))}
            {!ro && (
              <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); if (!/^[1-8][1-8]$/.test(newTooth.tooth)) return setErr("Tooth numbers are FDI, like 36."); setErr(""); dirty.current = true; setTeeth([...teeth, newTooth]); setNewTooth({ tooth: "", note: "" }); }}>
                <label className="sr-only" htmlFor="tn">Tooth number</label>
                <input id="tn" className="field w-16 py-1.5" inputMode="numeric" placeholder="36" value={newTooth.tooth} onChange={(e) => setNewTooth({ ...newTooth, tooth: e.target.value.replace(/\D/g, "").slice(0, 2) })} />
                <label className="sr-only" htmlFor="tnote">Note</label>
                <input id="tnote" className="field w-44 py-1.5" placeholder="caries, watch…" value={newTooth.note} onChange={(e) => setNewTooth({ ...newTooth, note: e.target.value })} />
                <button className="btn-ghost px-3 py-1.5">+ tooth</button>
              </form>
            )}
          </div>
        </section>
        {rxOn && p.rx && (
          <RxPanel ro={ro} lines={rx} onChange={(l) => { dirty.current = true; setRx(l); }} advice={notes.advice} onAdvice={(a) => set("advice", a)}
            alerts={p.rx.alerts} templates={p.rx.templates} medicines={p.rx.medicines} doctor={p.rx.doctor} defaultName={p.rx.defaultName}
            printHref={p.rx.printHref} whatsappHref={p.rx.whatsappHref} />
        )}
      </div>

      <section className="card flex w-full flex-col gap-3 border-2 border-navy p-5 lg:w-[400px] lg:shrink-0">
        <h2 className="text-lg font-semibold">{ro ? "Sent to reception" : "Send to reception"}</h2>
        <span className="text-xs font-bold tracking-wide text-muted">DONE TODAY · FROM YOUR PRICE LIST</span>
        {items.map((it, i) => (
          <div key={i} className="flex items-center justify-between gap-2 border-b border-line-soft pb-2 text-sm">
            <span>{it.name}{it.tooth ? ` · ${it.tooth}` : ""}{it.qty > 1 ? ` × ${it.qty}` : ""}</span>
            <span className="flex items-center gap-2"><span className="tabular-nums">{it.rupees}</span>{!ro && <button aria-label={`Remove ${it.name}`} className="text-muted" onClick={() => { dirty.current = true; setItems(items.filter((_, j) => j !== i)); }}>✕</button>}</span>
          </div>
        ))}
        {items.length === 0 && <p className="text-sm text-muted">Nothing added yet.</p>}
        {suggested.length > 0 && !ro && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl bg-gold-tint p-2 text-xs text-gold-text">
            Heard in the consult:
            {suggested.map((s) => <button key={s.priceItemId} className="pill bg-white py-1.5 text-gold-text" onClick={() => addItem(s.priceItemId)}>+ {s.name}</button>)}
          </div>
        )}
        {!ro && (
          <div className="flex gap-2">
            <label className="sr-only" htmlFor="pick">Add treatment</label>
            <select id="pick" className="field" value={pick} onChange={(e) => setPick(e.target.value)}>
              <option value="">Add treatment…</option>
              {Array.from(new Set(p.prices.map((x) => x.category))).map((c) => (
                <optgroup key={c} label={c || "Other"}>{p.prices.filter((x) => x.category === c).map((x) => <option key={x.id} value={x.id}>{x.name} · {x.rupees}</option>)}</optgroup>
              ))}
            </select>
            <button className="btn-ghost" disabled={!pick} onClick={() => { addItem(pick, teeth.length === 1 ? teeth[0].tooth : ""); setPick(""); }}>Add</button>
          </div>
        )}
        {!ro && !p.prices.length && (
          <p className="rounded-xl bg-gold-tint p-3 text-xs text-gold-text">
            The price list is empty. Write what you did in &quot;Done today&quot;; reception can type the items on the bill.
            {p.isOwner ? <> <a href="/studio/settings#prices" className="font-semibold">Set up the price list</a></> : " Ask the owner to set up the price list."}
          </p>
        )}
        <label className="flex flex-col gap-1 pt-1"><span className="text-xs font-bold tracking-wide text-muted">PLAN AHEAD</span>
          <textarea readOnly={ro} rows={2} className="field" placeholder="RCT sessions 2 and 3, then crown on 36" value={plan} onChange={(e) => { dirty.current = true; setPlan(e.target.value); }} /></label>
        <span className="pt-1 text-xs font-bold tracking-wide text-muted">NEXT VISIT</span>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Next visit in">
          {[[0, "None"], [3, "3 days"], [7, "1 week"], [14, "2 weeks"], [30, "1 month"], [180, "6 months"]].map(([d, l]) => {
            const on = d === 0 ? !nv : nv?.inDays === d;
            return <button key={d} disabled={ro} aria-pressed={on} className={`rounded-xl border px-3 py-2 text-sm font-semibold ${on ? "border-2 border-navy bg-navy-tint text-navy-deep" : "border-line bg-white"}`}
              onClick={() => { dirty.current = true; setNv(d === 0 ? null : { inDays: Number(d), minutes: nv?.minutes ?? 30, withSameDoctor: nv?.withSameDoctor ?? true, reason: nv?.reason ?? "" }); }}>{l}</button>;
          })}
        </div>
        {nv && (
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col"><span className="label">Length</span><select disabled={ro} className="field" value={nv.minutes} onChange={(e) => setNv({ ...nv, minutes: Number(e.target.value) })}>{[15, 30, 45, 60, 90, 120].map((m) => <option key={m} value={m}>{m} min</option>)}</select></label>
            <label className="flex items-end gap-2 pb-2.5 text-sm"><input type="checkbox" disabled={ro} checked={nv.withSameDoctor} onChange={(e) => setNv({ ...nv, withSameDoctor: e.target.checked })} />With me</label>
            <label className="col-span-2 flex flex-col"><span className="label">For</span><input readOnly={ro} className="field" placeholder="RCT session 2" value={nv.reason} onChange={(e) => setNv({ ...nv, reason: e.target.value })} /></label>
          </div>
        )}
        <label className="flex flex-col gap-1 pt-1"><span className="label">Note for reception (no medical detail)</span>
          <input readOnly={ro} className="field" placeholder="Give the after-care sheet" value={deskNote} onChange={(e) => { dirty.current = true; setDeskNote(e.target.value); }} /></label>
        {err && <p role="alert" className="text-sm text-danger-text">{err}</p>}
        {msg && <p className="text-sm text-navy-deep">{msg}</p>}
        {!ro && (
          <div className="flex flex-wrap gap-2 pt-1">
            <button className="btn-primary flex-1" disabled={busy} onClick={() => confirm("Sign these notes and send to reception? Signed notes can't be changed.") && save(true)}>Sign and send to reception</button>
            <button className="btn-ghost" disabled={busy} onClick={() => save(false)}>Save draft</button>
          </div>
        )}
        <p className="text-xs leading-relaxed text-muted">Reception sees the treatment, next visit and your note, never the visit notes.</p>
      </section>
    </div>
  );
}

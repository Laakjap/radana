"use client";
// Reception's Today screen: the day by chair, waiting room, new requests, booking and walk-ins.
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { call } from "./api";

export type Appt = {
  id: string; time: string; minutes: number; chairId: string | null; doctorLoginId: string | null; reason: string;
  status: "booked" | "checked_in" | "in_chair" | "done" | "no_show" | "cancelled"; source: string; checkedInAt: string | null;
  patient: { id: string; code: string; name: string; phone: string; medicalAlerts: string } | null;
  remindUrl?: string | null;
};
export type Handoff = {
  id: string; sentAt: string; doctor: string; doctorLoginId: string | null; deskNote: string; total: string;
  items: { name: string; qty: number; tooth: string; rupees: string }[];
  nextVisit: { inDays: number; minutes: number; withSameDoctor: boolean; reason: string } | null;
  nextDate: string | null;
  patient: { id: string; code: string; name: string; phone: string } | null;
};
export type Req = { id: string; name: string; phone: string; need: string; when: string; source: string; at: string };
export type Urgent = { id: string; at: string; sign: string; name: string; phoneEnds: string };
type Chair = { id: string; name: string };
type Doctor = { loginId: string; name: string };

const STATUS: Record<Appt["status"], { label: string; cls: string }> = {
  booked: { label: "Booked", cls: "bg-paper-soft text-body" },
  checked_in: { label: "Checked in", cls: "bg-navy-tint text-navy-deep" },
  in_chair: { label: "In chair", cls: "bg-gold-tint text-gold-text" },
  done: { label: "Done", cls: "bg-[#E4EEE6] text-[#24563A]" },
  no_show: { label: "No-show", cls: "bg-danger-tint text-danger-text" },
  cancelled: { label: "Cancelled", cls: "bg-paper text-muted line-through" },
};
const SLOT = 15; // minutes per grid row
const ROW = 30; // px per grid row
const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const clock = (t: string) => { const h = Number(t.slice(0, 2)); return `${((h + 11) % 12) + 1}:${t.slice(3)} ${h < 12 ? "am" : "pm"}`; };
const wa = (phone: string) => `https://wa.me/${phone.replace(/\D/g, "")}`;

export default function TodayClient(p: {
  date: string; today: string; label: string; prev: string; next: string;
  chairs: Chair[]; doctors: Doctor[]; appts: Appt[]; requests: Req[]; handoffs: Handoff[]; urgent: Urgent[]; refreshSeconds: number;
}) {
  const router = useRouter();
  const [open, setOpen] = useState<Appt | null>(null);
  const [booking, setBooking] = useState<null | BookStart>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => { const t = setInterval(() => router.refresh(), p.refreshSeconds * 1000); return () => clearInterval(t); }, [router, p.refreshSeconds]);
  useEffect(() => { if (open) setOpen(p.appts.find((a) => a.id === open.id) ?? null); }, [p.appts]); // eslint-disable-line react-hooks/exhaustive-deps

  const cols = useMemo(() => {
    const c: { id: string | null; name: string }[] = p.chairs.map((x) => ({ id: x.id, name: x.name }));
    if (!c.length || p.appts.some((a) => !a.chairId)) c.push({ id: null, name: p.chairs.length ? "No chair yet" : "Appointments" });
    return c;
  }, [p.chairs, p.appts]);
  const shown = p.appts.filter((a) => a.status !== "cancelled");
  const startMin = Math.min(9 * 60, ...shown.map((a) => Math.floor(toMin(a.time) / 60) * 60));
  const endMin = Math.max(21 * 60, ...shown.map((a) => Math.ceil((toMin(a.time) + a.minutes) / 60) * 60));
  const rows = (endMin - startMin) / SLOT;
  const waiting = p.appts.filter((a) => a.status === "checked_in");
  const doctorName = (id: string | null) => p.doctors.find((d) => d.loginId === id)?.name ?? "";
  const counts = { total: shown.length, done: p.appts.filter((a) => a.status === "done").length, noShow: p.appts.filter((a) => a.status === "no_show").length };

  async function act(url: string, method: string, body: unknown) {
    setBusy(true); setErr("");
    const r = await call(url, method, body);
    setBusy(false);
    if (!r.ok) { setErr(r.error); return false; }
    router.refresh();
    return true;
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col">
          <h1 className="font-serif text-3xl">{p.date === p.today ? "Today" : p.label}{p.date === p.today && <span className="text-xl text-muted"> · {p.label}</span>}</h1>
          <span className="text-sm text-body">{counts.total} appointments · {counts.done} done{counts.noShow ? ` · ${counts.noShow} no-show` : ""} · {p.chairs.length} chairs</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a className="btn-ghost" href={`/studio/today?date=${p.prev}`} aria-label="Previous day">←</a>
          {p.date !== p.today && <a className="btn-ghost" href="/studio/today">Today</a>}
          <form action="/studio/today" className="flex"><label className="sr-only" htmlFor="d">Go to date</label><input id="d" type="date" name="date" defaultValue={p.date} className="field py-2" onChange={(e) => e.currentTarget.form?.submit()} /></form>
          <a className="btn-ghost" href={`/studio/today?date=${p.next}`} aria-label="Next day">→</a>
          <button className="btn-ghost" onClick={() => setBooking({ walkIn: true })}>+ Walk-in</button>
          <button className="btn-primary" onClick={() => setBooking({})}>+ Book</button>
        </div>
      </div>
      {p.urgent.length > 0 && (
        <section role="alert" className="flex flex-col gap-2 rounded-2xl border-2 border-danger bg-danger-tint p-4 text-danger-text">
          <h2 className="text-base font-bold">Urgent: AI receptionist call</h2>
          {p.urgent.map((u) => (
            <div key={u.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-danger/30 pt-2 text-sm">
              <span><strong>{u.sign}</strong> · {u.name || "No name yet"} · {u.phoneEnds ? `phone ends ${u.phoneEnds}` : "no number yet"} · {u.at}</span>
              <button className="btn-danger px-3 py-2" disabled={busy} onClick={() => act(`/api/studio/clinic/urgent/${u.id}`, "POST", {})}>Dealt with</button>
            </div>
          ))}
        </section>
      )}
      {err && <p role="alert" className="rounded-xl bg-danger-tint p-3 text-sm text-danger-text">{err}</p>}
      {!p.chairs.length && <p className="rounded-xl bg-gold-tint p-3 text-sm text-gold-text">No chairs set up yet. The owner adds them in Team and settings; until then appointments show in one column.</p>}

      <div className="flex flex-col gap-5 xl:flex-row xl:items-start">
        <section className="card min-w-0 flex-1 overflow-x-auto p-4" aria-label="Calendar">
          <div className="grid gap-x-2" style={{ gridTemplateColumns: `52px repeat(${cols.length}, minmax(150px, 1fr))`, gridTemplateRows: `32px repeat(${rows}, ${ROW}px)`, minWidth: 52 + cols.length * 158 }}>
            {cols.map((c, i) => <strong key={c.id ?? "none"} className="truncate text-sm" style={{ gridColumn: i + 2, gridRow: 1 }}>{c.name}</strong>)}
            {Array.from({ length: rows }, (_, r) => r).filter((r) => (r * SLOT) % 30 === 0).map((r) => (
              <span key={r} className="border-t border-line-soft pt-0.5 text-[11px] text-muted" style={{ gridColumn: 1, gridRow: `${r + 2} / span 2` }}>{clock(hhmm(startMin + r * SLOT))}</span>
            ))}
            {cols.map((c, i) => Array.from({ length: rows / 2 }, (_, r) => (
              <button key={`${c.id}-${r}`} aria-label={`Book ${c.name} at ${clock(hhmm(startMin + r * 30))}`} onClick={() => setBooking({ time: hhmm(startMin + r * 30), chairId: c.id ?? undefined })}
                className="border-t border-line-soft hover:bg-paper-soft" style={{ gridColumn: i + 2, gridRow: `${r * 2 + 2} / span 2` }} />
            )))}
            {shown.map((a) => {
              const ci = cols.findIndex((c) => c.id === (a.chairId && p.chairs.some((x) => x.id === a.chairId) ? a.chairId : null));
              const r0 = Math.floor((toMin(a.time) - startMin) / SLOT);
              const span = Math.max(2, Math.ceil(a.minutes / SLOT));
              const s = STATUS[a.status];
              return (
                <button key={a.id} onClick={() => setOpen(a)} className={`z-10 my-0.5 flex flex-col overflow-hidden rounded-lg px-2 py-1 text-left ${s.cls}`} style={{ gridColumn: ci + 2, gridRow: `${r0 + 2} / span ${span}` }}>
                  <span className="truncate text-[13px] font-semibold text-ink">{a.patient?.name ?? "Patient"}</span>
                  <span className="truncate text-[11px]">{clock(a.time)} · {a.reason || "Visit"}{a.doctorLoginId ? ` · ${doctorName(a.doctorLoginId)}` : ""}</span>
                  <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide">{s.label}{a.patient?.medicalAlerts ? " · alert" : ""}{a.source === "ai_call" && <span className="truncate rounded bg-teal-deep px-1.5 normal-case tracking-normal text-white">AI receptionist</span>}</span>
                </button>
              );
            })}
          </div>
        </section>

        <div className="flex w-full flex-col gap-4 xl:w-80 xl:shrink-0">
          {p.handoffs.length > 0 && (
            <section className="card flex flex-col gap-3 border-2 border-gold-light p-4">
              <h2 className="text-base font-semibold">From doctors <span className="pill ml-1 bg-gold-tint text-gold-text">{p.handoffs.length}</span></h2>
              {p.handoffs.map((h) => (
                <div key={h.id} className="flex flex-col gap-1.5 border-t border-line-soft pt-2 text-sm">
                  <div className="flex justify-between gap-2"><strong>{h.patient?.name} <span className="font-normal text-muted">{h.patient?.code}</span></strong><span className="text-xs text-muted">{h.doctor}</span></div>
                  {h.items.length > 0 && <ul className="text-body">{h.items.map((i, k) => <li key={k} className="flex justify-between gap-2"><span>{i.name}{i.tooth ? ` · ${i.tooth}` : ""}{i.qty > 1 ? ` × ${i.qty}` : ""}</span><span className="tabular-nums">{i.rupees}</span></li>)}</ul>}
                  {h.items.length > 0 && <div className="flex justify-between font-semibold"><span>Total</span><span className="tabular-nums">{h.total}</span></div>}
                  {h.nextVisit && <span className="text-body">Next: {h.nextVisit.reason || "visit"} in {h.nextVisit.inDays} days, {h.nextVisit.minutes} min{h.nextVisit.withSameDoctor ? `, ${h.doctor}` : ""}</span>}
                  {h.deskNote && <span className="rounded-lg bg-paper-soft px-2 py-1 text-body">Note: {h.deskNote}</span>}
                  <div className="flex flex-wrap gap-2">
                    {h.nextVisit && h.patient && <button className="btn-ghost px-3 py-2" onClick={() => setBooking({ patient: h.patient!, prefill: { date: h.nextDate ?? p.date, minutes: String(h.nextVisit!.minutes), doctorLoginId: h.nextVisit!.withSameDoctor ? h.doctorLoginId ?? "" : "", reason: h.nextVisit!.reason } })}>Book next visit</button>}
                    <a className="btn-primary px-3 py-2" href={`/studio/bill/new?visit=${h.id}`}>Take payment</a>
                    <button className="text-xs text-muted underline" disabled={busy} onClick={() => confirm("Finish without a bill? It leaves this list.") && act(`/api/studio/clinic/visits/${h.id}/desk-done`, "POST", {})}>No bill</button>
                  </div>
                </div>
              ))}
            </section>
          )}
          <section className="card flex flex-col gap-2 p-4">
            <h2 className="text-base font-semibold">Waiting room</h2>
            {waiting.length === 0 && <p className="text-sm text-muted">Nobody waiting.</p>}
            {waiting.map((a) => (
              <button key={a.id} onClick={() => setOpen(a)} className="flex justify-between gap-2 border-t border-line-soft pt-2 text-left text-sm">
                <span>{a.patient?.name} · {a.patient?.code}</span>
                <span className="font-semibold text-gold-text">{a.checkedInAt ? `${Math.max(0, Math.round((Date.now() - Date.parse(a.checkedInAt)) / 60000))} min` : ""}</span>
              </button>
            ))}
          </section>
          <section className="card flex flex-col gap-2 p-4">
            <h2 className="text-base font-semibold">New requests {p.requests.length > 0 && <span className="pill ml-1 bg-navy-tint text-navy-deep">{p.requests.length}</span>}</h2>
            {p.requests.length === 0 && <p className="text-sm text-muted">No new requests from the website or calls.</p>}
            {p.requests.map((r) => (
              <div key={r.id} className="flex flex-col gap-1.5 border-t border-line-soft pt-2 text-sm">
                <div className="flex justify-between gap-2"><strong>{r.name}</strong><span className="pill bg-navy-tint text-navy-deep">{r.source}</span></div>
                <span className="text-body">{[r.need, r.when].filter(Boolean).join(" · ")}</span>
                <div className="flex flex-wrap gap-2">
                  <button className="btn-primary px-3 py-2" onClick={() => setBooking({ request: r })}>Put on calendar</button>
                  <a className="btn-ghost px-3 py-2" href={`tel:${r.phone}`}>Call</a>
                  <a className="btn-ghost px-3 py-2" href={wa(r.phone)} target="_blank" rel="noopener">WhatsApp</a>
                  <button className="text-xs text-muted underline" disabled={busy} onClick={() => act(`/api/studio/clinic/requests/${r.id}`, "POST", { close: true })}>Close</button>
                </div>
              </div>
            ))}
          </section>
        </div>
      </div>

      {open && <ApptPanel a={open} chairs={p.chairs} doctors={p.doctors} busy={busy} err={err} onClose={() => { setOpen(null); setErr(""); }} act={act} />}
      {booking && <BookDialog date={p.date} chairs={p.chairs} doctors={p.doctors} start={booking} onClose={() => { setBooking(null); setErr(""); }} onDone={() => { setBooking(null); router.refresh(); }} />}
    </div>
  );
}

function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === "Escape" && onClose(); window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-0 sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div className="max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-white p-5 sm:max-w-lg sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between gap-3"><h2 className="font-serif text-2xl">{title}</h2><button onClick={onClose} className="btn-ghost px-3 py-1.5" aria-label="Close">✕</button></div>
        {children}
      </div>
    </div>
  );
}

function SlotFields({ v, set, chairs, doctors, hideDate }: { v: Record<string, string>; set: (k: string, val: string) => void; chairs: Chair[]; doctors: Doctor[]; hideDate?: boolean }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      {!hideDate && <label className="flex flex-col"><span className="label">Date</span><input type="date" className="field" value={v.date} onChange={(e) => set("date", e.target.value)} /></label>}
      {!hideDate && <label className="flex flex-col"><span className="label">Time</span><input type="time" step={300} className="field" value={v.time} onChange={(e) => set("time", e.target.value)} /></label>}
      <label className="flex flex-col"><span className="label">Length</span>
        <select className="field" value={v.minutes} onChange={(e) => set("minutes", e.target.value)}>{[15, 20, 30, 45, 60, 90, 120].map((m) => <option key={m} value={m}>{m < 60 ? `${m} min` : `${m / 60} hr${m > 60 ? "s" : ""}`}</option>)}</select></label>
      <label className="flex flex-col"><span className="label">Chair</span>
        <select className="field" value={v.chairId} onChange={(e) => set("chairId", e.target.value)}><option value="">Not decided</option>{chairs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      <label className="col-span-2 flex flex-col"><span className="label">Doctor</span>
        <select className="field" value={v.doctorLoginId} onChange={(e) => set("doctorLoginId", e.target.value)}><option value="">Any doctor</option>{doctors.map((d) => <option key={d.loginId} value={d.loginId}>{d.name}</option>)}</select></label>
      <label className="col-span-2 flex flex-col"><span className="label">Reason</span><input className="field" value={v.reason} maxLength={120} placeholder="Tooth pain, cleaning, RCT session 2…" onChange={(e) => set("reason", e.target.value)} /></label>
    </div>
  );
}

function ApptPanel({ a, chairs, doctors, busy, err, onClose, act }: { a: Appt; chairs: Chair[]; doctors: Doctor[]; busy: boolean; err: string; onClose: () => void; act: (u: string, m: string, b: unknown) => Promise<boolean> }) {
  const [moving, setMoving] = useState(false);
  const [v, setV] = useState({ date: "", time: a.time, minutes: String(a.minutes), chairId: a.chairId ?? "", doctorLoginId: a.doctorLoginId ?? "", reason: a.reason });
  const url = `/api/studio/clinic/appointments/${a.id}`;
  const go = (status: string) => act(url, "PATCH", { status });
  const NEXT: Record<Appt["status"], [string, string, string][]> = {
    booked: [["checked_in", "Check in", "btn-primary"], ["no_show", "No-show", "btn-ghost"], ["cancelled", "Cancel", "btn-danger"]],
    checked_in: [["in_chair", "Send to chair", "btn-primary"], ["booked", "Undo check-in", "btn-ghost"], ["cancelled", "Cancel", "btn-danger"]],
    in_chair: [["done", "Mark done", "btn-primary"], ["checked_in", "Back to waiting", "btn-ghost"]],
    done: [["in_chair", "Reopen", "btn-ghost"]],
    no_show: [["booked", "Undo no-show", "btn-ghost"]],
    cancelled: [["booked", "Restore", "btn-ghost"]],
  };
  return (
    <Dialog title={a.patient?.name ?? "Appointment"} onClose={onClose}>
      <div className="flex flex-col gap-3 text-sm">
        <div className="flex flex-wrap gap-2 text-body">
          <span className="pill bg-paper-soft">{a.patient?.code}</span>
          <span>{clock(a.time)} · {a.minutes} min</span>
          <span>{chairs.find((c) => c.id === a.chairId)?.name ?? "No chair"}</span>
          {a.doctorLoginId && <span>{doctors.find((d) => d.loginId === a.doctorLoginId)?.name}</span>}
          <span className={`pill ${STATUS[a.status].cls}`}>{STATUS[a.status].label}</span>
          {a.source === "ai_call" && <span className="pill bg-teal-deep text-white">AI receptionist</span>}
        </div>
        {a.reason && <p>{a.reason}</p>}
        {a.patient?.medicalAlerts && <p className="rounded-xl bg-danger-tint p-3 text-danger-text"><strong>Medical alert:</strong> {a.patient.medicalAlerts}</p>}
        <div className="flex flex-wrap gap-2">
          {NEXT[a.status].map(([s, label, cls]) => <button key={s} disabled={busy} className={cls} onClick={() => go(s)}>{label}</button>)}
        </div>
        <div className="flex flex-wrap gap-2">
          {a.patient?.phone && <a className="btn-ghost" href={`tel:${a.patient.phone}`}>Call</a>}
          {a.patient?.phone && <a className="btn-ghost" href={a.remindUrl ?? wa(a.patient.phone)} target="_blank" rel="noopener">{a.remindUrl ? "Remind on WhatsApp" : "WhatsApp"}</a>}
          {a.patient && <a className="btn-ghost" href={`/studio/bill/new?patient=${a.patient.id}`}>New bill</a>}
          {a.patient && <a className="btn-ghost" href={`/studio/patients/${a.patient.id}`}>Patient record</a>}
          {["booked", "checked_in", "no_show", "cancelled"].includes(a.status) && <button className="btn-ghost" onClick={() => setMoving(!moving)}>Move</button>}
        </div>
        {moving && (
          <div className="flex flex-col gap-3 border-t border-line-soft pt-3">
            <SlotFields v={v} set={(k, val) => setV({ ...v, [k]: val })} chairs={chairs} doctors={doctors} />
            <button className="btn-primary" disabled={busy || !v.date} onClick={async () => { if (await act(url, "PATCH", { move: { ...v, minutes: Number(v.minutes) } })) onClose(); }}>Move appointment</button>
          </div>
        )}
        {err && <p role="alert" className="text-danger-text">{err}</p>}
      </div>
    </Dialog>
  );
}

type Found = { id: string; code: string; name: string; phone: string; age: number | null; gender: string };
type BookStart = {
  walkIn?: boolean; request?: Req; time?: string; chairId?: string;
  patient?: { id: string; code: string; name: string; phone: string };
  prefill?: { date: string; minutes: string; doctorLoginId: string; reason: string };
};

function BookDialog({ date, chairs, doctors, start, onClose, onDone }: { date: string; chairs: Chair[]; doctors: Doctor[]; start: BookStart; onClose: () => void; onDone: () => void }) {
  const r = start.request;
  const [q, setQ] = useState(r?.phone.replace("+91", "") ?? "");
  const [found, setFound] = useState<Found[]>([]);
  const [picked, setPicked] = useState<Found | null>(start.patient ? { ...start.patient, age: null, gender: "" } : null);
  const [isNew, setIsNew] = useState(false);
  const [np, setNp] = useState({ name: r?.name ?? "", phone: r?.phone.replace("+91", "") ?? "", age: "", gender: "", medicalAlerts: "" });
  const pf = start.prefill;
  const [v, setV] = useState({ date: pf?.date ?? date, time: start.time ?? "10:00", minutes: pf?.minutes ?? "30", chairId: start.chairId ?? "", doctorLoginId: pf?.doctorLoginId ?? "", reason: pf?.reason ?? r?.need ?? "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const s = q.trim();
    if (s.length < 2) { setFound([]); return; }
    const t = setTimeout(async () => {
      const res = await call(`/api/studio/clinic/patients?q=${encodeURIComponent(s)}`, "GET");
      if (res.ok) setFound(res.data.patients as Found[]);
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  async function save() {
    setBusy(true); setErr("");
    const who = picked ? { patientId: picked.id } : { patient: { ...np, age: np.age === "" ? undefined : Number(np.age) } };
    const slot = { ...v, minutes: Number(v.minutes) };
    const res = r
      ? await call(`/api/studio/clinic/requests/${r.id}`, "POST", { accept: { ...slot, ...(picked ? { patientId: picked.id } : {}) } })
      : await call("/api/studio/clinic/appointments", "POST", { ...slot, ...who, walkIn: !!start.walkIn });
    setBusy(false);
    if (!res.ok) return setErr(res.error);
    onDone();
  }

  const title = start.walkIn ? "Walk-in" : r ? "Put request on calendar" : "Book appointment";
  const ready = (picked || r || (isNew && np.name.trim())) && (start.walkIn || (v.date && v.time));
  return (
    <Dialog title={title} onClose={onClose}>
      <div className="flex flex-col gap-4 text-sm">
        {r && <p className="rounded-xl bg-navy-tint p-3 text-navy-deep">{r.name} · {r.phone} · asked for {[r.need, r.when].filter(Boolean).join(", ") || "a visit"}. {picked ? "" : "If this phone number is already a patient, we use that record."}</p>}
        {!picked && !isNew && (
          <div className="flex flex-col gap-2">
            <label className="flex flex-col"><span className="label">Find patient (name, phone or P-number)</span><input autoFocus className="field" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Asha, 98450…, P-12" /></label>
            {found.map((f) => (
              <button key={f.id} onClick={() => setPicked(f)} className="flex justify-between rounded-xl border border-line px-3 py-2 text-left hover:border-navy">
                <span><strong>{f.name}</strong> <span className="text-muted">{[f.age != null ? `${f.age}${f.gender}` : f.gender, f.phone.replace("+91", "")].filter(Boolean).join(" · ")}</span></span><span className="text-muted">{f.code}</span>
              </button>
            ))}
            {!r && <button className="btn-ghost self-start" onClick={() => { setIsNew(true); if (/^\d/.test(q)) setNp({ ...np, phone: q }); else setNp({ ...np, name: q }); }}>+ New patient</button>}
          </div>
        )}
        {picked && <div className="flex items-center justify-between rounded-xl bg-paper-soft px-3 py-2"><span><strong>{picked.name}</strong> · {picked.code}</span><button className="text-xs underline" onClick={() => setPicked(null)}>Change</button></div>}
        {isNew && !picked && (
          <div className="grid grid-cols-2 gap-3">
            <label className="col-span-2 flex flex-col"><span className="label">Name</span><input autoFocus className="field" value={np.name} onChange={(e) => setNp({ ...np, name: e.target.value })} /></label>
            <label className="flex flex-col"><span className="label">Mobile</span><input className="field" inputMode="tel" value={np.phone} onChange={(e) => setNp({ ...np, phone: e.target.value })} /></label>
            <label className="flex flex-col"><span className="label">Age</span><input className="field" inputMode="numeric" value={np.age} onChange={(e) => setNp({ ...np, age: e.target.value.replace(/\D/g, "").slice(0, 3) })} /></label>
            <label className="flex flex-col"><span className="label">Gender</span><select className="field" value={np.gender} onChange={(e) => setNp({ ...np, gender: e.target.value })}><option value="">Not said</option><option value="female">Female</option><option value="male">Male</option><option value="other">Other</option></select></label>
            <label className="col-span-2 flex flex-col"><span className="label">Medical alerts (allergies, conditions, medicines)</span><input className="field" value={np.medicalAlerts} onChange={(e) => setNp({ ...np, medicalAlerts: e.target.value })} /></label>
            <button className="col-span-2 text-left text-xs underline" onClick={() => setIsNew(false)}>Search instead</button>
          </div>
        )}
        <SlotFields v={v} set={(k, val) => setV({ ...v, [k]: val })} chairs={chairs} doctors={doctors} hideDate={start.walkIn} />
        {err && <p role="alert" className="text-danger-text">{err}</p>}
        <button className="btn-primary" disabled={busy || !ready} onClick={save}>{busy ? "Saving…" : start.walkIn ? "Check in now" : "Book"}</button>
      </div>
    </Dialog>
  );
}

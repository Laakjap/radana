"use client";
// Prescription on the doctor's visit screen: medicine lines, the doctor's templates,
// an allergy warning, and (once signed) print and WhatsApp for the patient.
// Radana never fills in a medicine or dose: the doctor writes every line.
import { useMemo, useState } from "react";
import { call } from "./api";
import { allergyWarnings } from "@/lib/clinic/rx-shared";
import type { RxLine } from "@/lib/clinic/types";

type Template = { id: string; name: string; lines: RxLine[]; advice: string };
type Doctor = { name: string; qualifications: string; regNo: string } | null;
const empty = (): RxLine => ({ medicine: "", dose: "", when: "", days: "", note: "" });
const WHEN = ["1-0-1", "1-1-1", "1-0-0", "0-0-1", "SOS"];

export default function RxPanel(p: {
  ro: boolean; lines: RxLine[]; onChange: (l: RxLine[]) => void; advice: string; onAdvice: (a: string) => void;
  alerts: string; templates: Template[]; medicines: string[]; doctor: Doctor; defaultName: string;
  printHref: string | null; whatsappHref: string | null;
}) {
  const [templates, setTemplates] = useState(p.templates);
  const [doctor, setDoctor] = useState<Doctor>(p.doctor);
  const [editDoc, setEditDoc] = useState(!p.doctor && !p.ro);
  const [doc, setDoc] = useState({ name: p.doctor?.name ?? p.defaultName, qualifications: p.doctor?.qualifications ?? "", regNo: p.doctor?.regNo ?? "" });
  const [tName, setTName] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const lines = p.lines.length || p.ro ? p.lines : [empty()];
  const warnings = useMemo(() => allergyWarnings(p.alerts, p.lines), [p.alerts, p.lines]);

  const set = (i: number, k: keyof RxLine, v: string) => p.onChange(lines.map((l, j) => (j === i ? { ...l, [k]: v } : l)));
  const apply = (t: Template) => { p.onChange(t.lines.map((l) => ({ ...l }))); if (!p.advice.trim() && t.advice) p.onAdvice(t.advice); setMsg(`Template "${t.name}" added. Check each line.`); };

  async function saveTemplate() {
    setErr(""); setMsg("");
    const r = await call("/api/studio/clinic/rx/templates", "POST", { name: tName, lines: p.lines, advice: p.advice });
    if (!r.ok) return setErr(r.error);
    setTemplates(r.data.templates as Template[]); setTName(""); setMsg("Template saved.");
  }
  async function removeTemplate(id: string) {
    const r = await call(`/api/studio/clinic/rx/templates?id=${encodeURIComponent(id)}`, "DELETE", {});
    if (r.ok) setTemplates(r.data.templates as Template[]);
  }
  async function saveDoctor() {
    setErr("");
    const r = await call("/api/studio/clinic/rx/doctor", "PUT", doc);
    if (!r.ok) return setErr(r.error);
    setDoctor(r.data.doctor as Doctor); setEditDoc(false);
  }

  return (
    <section className="card flex flex-col gap-3 p-5" aria-labelledby="rx-h">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="rx-h" className="text-lg font-semibold">Prescription</h2>
        {p.ro && (p.printHref || p.whatsappHref) && (
          <div className="flex flex-wrap gap-2">
            {p.whatsappHref && <a href={p.whatsappHref} target="_blank" rel="noopener" className="btn-primary px-4 py-2 text-sm no-underline">Send on WhatsApp</a>}
            {p.printHref && <a href={p.printHref} target="_blank" rel="noopener" className="btn-ghost px-4 py-2 text-sm no-underline">Print</a>}
          </div>
        )}
      </div>
      {p.alerts.trim() && <p className="rounded-xl bg-danger-tint px-3 py-2 text-sm text-danger-text"><strong>Alert:</strong> {p.alerts}</p>}

      {!p.ro && (templates.length > 0) && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted">Your templates:</span>
          {templates.map((t) => (
            <span key={t.id} className="inline-flex items-center gap-1 rounded-full border border-line bg-white pl-3 pr-1">
              <button className="py-1.5 text-sm" onClick={() => apply(t)}>{t.name}</button>
              <button aria-label={`Delete template ${t.name}`} className="px-1.5 text-muted" onClick={() => confirm(`Delete the template "${t.name}"?`) && removeTemplate(t.id)}>✕</button>
            </span>
          ))}
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full min-w-[620px] text-sm">
          <thead><tr className="text-left text-xs font-bold text-muted"><th className="p-1.5">MEDICINE</th><th className="p-1.5">DOSE</th><th className="p-1.5">WHEN</th><th className="p-1.5">DAYS</th><th className="p-1.5">NOTE</th>{!p.ro && <th />}</tr></thead>
          <tbody>
            {lines.map((l, i) => (
              <tr key={i} className="border-t border-line-soft">
                {p.ro ? (
                  <><td className="p-1.5 font-semibold">{l.medicine}</td><td className="p-1.5">{l.dose}</td><td className="p-1.5">{l.when}</td><td className="p-1.5">{l.days}</td><td className="p-1.5">{l.note}</td></>
                ) : (
                  <>
                    <td className="p-1"><label className="sr-only" htmlFor={`rxm${i}`}>Medicine {i + 1}</label><input id={`rxm${i}`} list="rx-meds" className="field py-1.5" value={l.medicine} onChange={(e) => set(i, "medicine", e.target.value)} placeholder="Medicine" /></td>
                    <td className="p-1 w-28"><label className="sr-only" htmlFor={`rxd${i}`}>Dose</label><input id={`rxd${i}`} className="field py-1.5" value={l.dose} onChange={(e) => set(i, "dose", e.target.value)} placeholder="Dose" /></td>
                    <td className="p-1 w-28"><label className="sr-only" htmlFor={`rxw${i}`}>When</label><input id={`rxw${i}`} list="rx-when" className="field py-1.5" value={l.when} onChange={(e) => set(i, "when", e.target.value)} placeholder="1-0-1" /></td>
                    <td className="p-1 w-20"><label className="sr-only" htmlFor={`rxy${i}`}>Days</label><input id={`rxy${i}`} inputMode="numeric" className="field py-1.5" value={l.days} onChange={(e) => set(i, "days", e.target.value)} placeholder="5" /></td>
                    <td className="p-1"><label className="sr-only" htmlFor={`rxn${i}`}>Note</label><input id={`rxn${i}`} className="field py-1.5" value={l.note} onChange={(e) => set(i, "note", e.target.value)} placeholder="After food" /></td>
                    <td className="p-1"><button aria-label={`Remove line ${i + 1}`} className="px-2 text-muted" onClick={() => p.onChange(lines.filter((_, j) => j !== i))}>✕</button></td>
                  </>
                )}
              </tr>
            ))}
            {p.ro && !lines.length && <tr><td colSpan={5} className="p-2 text-muted">No medicines prescribed.</td></tr>}
          </tbody>
        </table>
        <datalist id="rx-meds">{p.medicines.map((m) => <option key={m} value={m} />)}</datalist>
        <datalist id="rx-when">{WHEN.map((w) => <option key={w} value={w} />)}</datalist>
      </div>
      {!p.ro && <button className="btn-ghost self-start px-3 py-1.5 text-sm" onClick={() => p.onChange([...lines, empty()])}>+ Add medicine</button>}
      {warnings.length > 0 && <ul role="alert" className="rounded-xl bg-danger-tint px-3 py-2 text-sm text-danger-text">{warnings.map((w) => <li key={w}>Check: {w}</li>)}</ul>}

      {!p.ro && p.lines.length > 0 && (
        <div className="flex flex-wrap items-end gap-2 border-t border-line-soft pt-3">
          <label className="flex flex-col"><span className="label">Save these lines as a template</span><input className="field w-56 py-1.5" placeholder="After extraction" value={tName} onChange={(e) => setTName(e.target.value)} /></label>
          <button className="btn-ghost px-3 py-1.5 text-sm" disabled={!tName.trim()} onClick={saveTemplate}>Save template</button>
        </div>
      )}

      <div className="border-t border-line-soft pt-3 text-sm">
        {editDoc ? (
          <div className="grid gap-2 sm:grid-cols-3">
            <p className="text-xs text-muted sm:col-span-3">Your details printed on every prescription (once).</p>
            <label className="flex flex-col"><span className="label">Name</span><input className="field py-1.5" value={doc.name} onChange={(e) => setDoc({ ...doc, name: e.target.value })} /></label>
            <label className="flex flex-col"><span className="label">Qualifications</span><input className="field py-1.5" placeholder="BDS, MDS" value={doc.qualifications} onChange={(e) => setDoc({ ...doc, qualifications: e.target.value })} /></label>
            <label className="flex flex-col"><span className="label">Registration no.</span><input className="field py-1.5" value={doc.regNo} onChange={(e) => setDoc({ ...doc, regNo: e.target.value })} /></label>
            <button className="btn-ghost self-start px-3 py-1.5 text-sm" onClick={saveDoctor}>Save my details</button>
          </div>
        ) : (
          <p className="text-muted">Printed as: <strong className="text-ink">{doctor?.name}{doctor?.qualifications ? `, ${doctor.qualifications}` : ""}{doctor?.regNo ? ` · Reg. ${doctor.regNo}` : " · no registration no."}</strong> {!p.ro && <button className="ml-1 font-semibold text-navy" onClick={() => setEditDoc(true)}>Change</button>}</p>
        )}
      </div>
      {err && <p role="alert" className="text-sm text-danger-text">{err}</p>}
      {msg && <p className="text-sm text-navy-deep">{msg}</p>}
      <p className="text-xs text-muted">Doctors and the owner only. Radana never suggests medicines or doses. Print and WhatsApp unlock once the visit is signed.</p>
    </section>
  );
}

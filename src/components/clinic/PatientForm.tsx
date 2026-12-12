"use client";
// Add or edit a patient's basic details (not clinical notes).
import { useState } from "react";
import { useRouter } from "next/navigation";
import { call } from "./api";

type V = { name: string; phone: string; age: string; gender: string; medicalAlerts: string };

export default function PatientForm({ id, initial, onSavedHref }: { id?: string; initial?: V; onSavedHref?: string }) {
  const router = useRouter();
  const [v, setV] = useState<V>(initial ?? { name: "", phone: "", age: "", gender: "", medicalAlerts: "" });
  const [err, setErr] = useState("");
  const [ok, setOk] = useState("");
  const [busy, setBusy] = useState(false);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(""); setOk("");
    const body = { ...v, age: v.age === "" ? undefined : Number(v.age) };
    const r = id ? await call(`/api/studio/clinic/patients/${id}`, "PATCH", body) : await call("/api/studio/clinic/patients", "POST", body);
    setBusy(false);
    if (!r.ok) return setErr(r.error);
    if (!id) { router.push(onSavedHref ?? `/studio/patients/${r.data.id}`); return; }
    setOk("Saved.");
    router.refresh();
  }
  return (
    <form onSubmit={save} className="grid grid-cols-2 gap-3 text-sm">
      <label className="col-span-2 flex flex-col"><span className="label">Name</span><input required className="field" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></label>
      <label className="flex flex-col"><span className="label">Mobile</span><input className="field" inputMode="tel" value={v.phone} onChange={(e) => setV({ ...v, phone: e.target.value })} /></label>
      <label className="flex flex-col"><span className="label">Age</span><input className="field" inputMode="numeric" value={v.age} onChange={(e) => setV({ ...v, age: e.target.value.replace(/\D/g, "").slice(0, 3) })} /></label>
      <label className="flex flex-col"><span className="label">Gender</span><select className="field" value={v.gender} onChange={(e) => setV({ ...v, gender: e.target.value })}><option value="">Not said</option><option value="female">Female</option><option value="male">Male</option><option value="other">Other</option></select></label>
      <label className="col-span-2 flex flex-col"><span className="label">Medical alerts (allergies, conditions, medicines)</span><textarea className="field min-h-[70px]" value={v.medicalAlerts} maxLength={500} onChange={(e) => setV({ ...v, medicalAlerts: e.target.value })} /></label>
      {err && <p role="alert" className="col-span-2 text-danger-text">{err}</p>}
      {ok && <p className="col-span-2 text-[#24563A]">{ok}</p>}
      <button className="btn-primary col-span-2 sm:col-span-1" disabled={busy}>{busy ? "Saving…" : id ? "Save changes" : "Add patient"}</button>
    </form>
  );
}

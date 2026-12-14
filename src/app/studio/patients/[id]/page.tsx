import { clinicAbilityPage } from "@/lib/clinic/page";
import { openPatient, ageOf, genderShort } from "@/lib/clinic/patients";
import { STATUS_LABEL } from "@/lib/clinic/desk";
import { istParts, dayLabel, clock } from "@/lib/clinic/time";
import { store } from "@/lib/store";
import { patientVisits } from "@/lib/clinic/visits";
import { can } from "@/lib/clinic/access";
import { patientBalance } from "@/lib/clinic/billing";
import { formatRupees } from "@/lib/clinic/settings";
import { HttpError } from "@/lib/auth/errors";
import Shell from "@/components/clinic/Shell";
import PatientForm from "@/components/clinic/PatientForm";
import StudioMessage from "@/components/studio/Message";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false }, title: "Patient · Radana Clinic" };

export default async function PatientPage({ params }: { params: { id: string } }) {
  const { ctx, error, canSwitch } = await clinicAbilityPage("patients");
  if (!ctx) return <StudioMessage title="Not available">{error}</StudioMessage>;
  let p;
  try { p = await openPatient(ctx, params.id); } catch (e) { if (e instanceof HttpError) return <StudioMessage title="Not found">That patient isn&apos;t in this clinic. <a href="/studio/patients">Back to patients</a></StudioMessage>; throw e; }
  const [visits, chairs, notes] = await Promise.all([store.clinic.listPatientAppointments(p.id), store.clinic.listChairs(ctx.tenant.id), patientVisits(ctx, p.id)]);
  const clinical = can(ctx.membership.role, "clinical");
  const deskOk = can(ctx.membership.role, "desk");
  const money = deskOk ? await patientBalance(ctx, p.id) : null;
  const byAppt = new Map(notes.map((n) => [n.appointmentId, n]));
  const age = ageOf(p);
  return (
    <Shell ctx={ctx} active="patients" guide="patient" canSwitch={canSwitch}>
      <div className="flex flex-col gap-5">
        <a href="/studio/patients" className="text-sm">← Patients</a>
        <div className="card flex flex-wrap items-center justify-between gap-3 p-5">
          <div className="flex flex-col gap-1">
            <h1 className="font-serif text-3xl">{p.name} <span className="text-lg text-muted">{[age, genderShort(p.gender)].filter(Boolean).join(" ")}</span></h1>
            <span className="text-sm text-body">{p.code}{p.phone ? ` · ${p.phone.replace("+91", "")}` : ""} · added {new Date(p.createdAt).toLocaleDateString("en-IN")}</span>
            {p.medicalAlerts && <span className="mt-1 rounded-xl bg-danger-tint px-3 py-2 text-sm text-danger-text"><strong>Medical alert:</strong> {p.medicalAlerts}</span>}
          </div>
          <div className="flex flex-wrap gap-2">
            {p.phone && <a className="btn-ghost" href={`tel:${p.phone}`}>Call</a>}
            {p.phone && <a className="btn-ghost" href={`https://wa.me/${p.phone.replace(/\D/g, "")}`} target="_blank" rel="noopener">WhatsApp</a>}
            {deskOk && <a className="btn-primary" href={`/studio/bill/new?patient=${p.id}`}>New bill</a>}
          </div>
        </div>
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
          <section className="card flex-1 p-5">
            <h2 className="mb-3 text-lg font-semibold">Visits</h2>
            {visits.length === 0 && <p className="text-sm text-body">No visits yet.</p>}
            <ul className="flex flex-col">
              {visits.map((v) => { const t = istParts(v.start); return (
                <li key={v.id} className="flex flex-col gap-1 border-t border-line-soft py-2 text-sm">
                  <div className="flex flex-wrap justify-between gap-2">
                    <span>{dayLabel(t.date)} {t.date.slice(0, 4)} · {clock(t.time)}{v.reason ? ` · ${v.reason}` : ""}{chairs.find((c) => c.id === v.chairId) ? ` · ${chairs.find((c) => c.id === v.chairId)!.name}` : ""}</span>
                    <span className="flex items-center gap-2">{clinical && byAppt.has(v.id) && <a href={`/studio/visit/${v.id}`} className="text-xs">Notes</a>}<span className="pill bg-paper-soft text-body">{STATUS_LABEL[v.status]}</span></span>
                  </div>
                  {(() => { const n = byAppt.get(v.id); if (!n) return null;
                    const treat = n.items.map((i) => i.name + (i.tooth ? ` (${i.tooth})` : "")).join(", ");
                    const full = "notes" in n ? n : null;
                    return <span className="text-body">{full && (full.notes.diagnosis || full.notes.doneToday) ? `${full.notes.diagnosis || full.notes.doneToday}. ` : ""}{treat ? `Treatment: ${treat}.` : ""}{full?.plan ? ` Plan: ${full.plan}` : ""}</span>; })()}
                </li>
              ); })}
            </ul>
            <p className="mt-4 text-xs text-muted">{clinical ? "Visit notes are shown to doctors and the owner only." : "Visit notes are for doctors only; you see the treatment done."}</p>
          </section>
          <div className="flex w-full flex-col gap-5 lg:w-96">
          {money && (
            <section className="card p-5">
              <h2 className="mb-2 text-lg font-semibold">Bills {money.duePaise > 0 && <span className="pill ml-1 bg-gold-tint text-gold-text">{formatRupees(money.duePaise)} due</span>}</h2>
              {money.bills.length === 0 && <p className="text-sm text-body">No bills yet.</p>}
              <ul>{money.bills.map((b) => <li key={b.id} className="flex justify-between border-t border-line-soft py-2 text-sm"><a href={`/studio/bill/${b.id}`}>{b.number} · {new Date(b.createdAt).toLocaleDateString("en-IN")}</a><span className="tabular-nums">{b.status === "void" ? "Cancelled" : b.status === "paid" ? formatRupees(b.totalPaise) : `${formatRupees(b.totalPaise - b.paidPaise)} due`}</span></li>)}</ul>
            </section>
          )}
          <section className="card w-full p-5">
            <h2 className="mb-3 text-lg font-semibold">Details</h2>
            <PatientForm id={p.id} initial={{ name: p.name, phone: p.phone.replace("+91", ""), age: age == null ? "" : String(age), gender: p.gender, medicalAlerts: p.medicalAlerts }} />
          </section>
          </div>
        </div>
      </div>
    </Shell>
  );
}

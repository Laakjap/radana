import { clinicAbilityPage } from "@/lib/clinic/page";
import { openPatient, ageOf, genderShort } from "@/lib/clinic/patients";
import { STATUS_LABEL } from "@/lib/clinic/desk";
import { istParts, dayLabel, clock } from "@/lib/clinic/time";
import { store } from "@/lib/store";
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
  const [visits, chairs] = await Promise.all([store.clinic.listPatientAppointments(p.id), store.clinic.listChairs(ctx.tenant.id)]);
  const age = ageOf(p);
  return (
    <Shell ctx={ctx} active="patients" canSwitch={canSwitch}>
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
          </div>
        </div>
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
          <section className="card flex-1 p-5">
            <h2 className="mb-3 text-lg font-semibold">Visits</h2>
            {visits.length === 0 && <p className="text-sm text-body">No visits yet.</p>}
            <ul className="flex flex-col">
              {visits.map((v) => { const t = istParts(v.start); return (
                <li key={v.id} className="flex flex-wrap justify-between gap-2 border-t border-line-soft py-2 text-sm">
                  <span>{dayLabel(t.date)} {t.date.slice(0, 4)} · {clock(t.time)}{v.reason ? ` · ${v.reason}` : ""}{chairs.find((c) => c.id === v.chairId) ? ` · ${chairs.find((c) => c.id === v.chairId)!.name}` : ""}</span>
                  <span className="pill bg-paper-soft text-body">{STATUS_LABEL[v.status]}</span>
                </li>
              ); })}
            </ul>
            <p className="mt-4 text-xs text-muted">Visit notes and treatment plans arrive with the doctor screen. Only doctors and the owner will see them.</p>
          </section>
          <section className="card w-full p-5 lg:w-96">
            <h2 className="mb-3 text-lg font-semibold">Details</h2>
            <PatientForm id={p.id} initial={{ name: p.name, phone: p.phone.replace("+91", ""), age: age == null ? "" : String(age), gender: p.gender, medicalAlerts: p.medicalAlerts }} />
          </section>
        </div>
      </div>
    </Shell>
  );
}

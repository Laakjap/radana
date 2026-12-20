import { notFound } from "next/navigation";
import { clinicAbilityPage } from "@/lib/clinic/page";
import { store } from "@/lib/store";
import { featureOn } from "@/lib/features";
import { getDoctorDetails, ageOf } from "@/lib/clinic/rx";
import { istParts, niceDate } from "@/lib/clinic/time";
import { audit, loginActor } from "@/lib/tenants";
import PrintButton from "@/components/PrintButton";
import StudioMessage from "@/components/studio/Message";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false }, title: "Prescription · Radana Clinic" };

// The patient's printed prescription. Doctors and the owner only; signed visits only.
export default async function RxPrint({ params }: { params: { visitId: string } }) {
  if (!(await featureOn("prescriptions"))) notFound();
  const { ctx, error } = await clinicAbilityPage("clinical");
  if (!ctx) return <StudioMessage title="Not available">{error}</StudioMessage>;
  const v = await store.clinic.getVisit(params.visitId);
  if (!v || v.tenantId !== ctx.tenant.id) notFound();
  if (v.status !== "signed") return <StudioMessage title="Not signed yet">Sign the visit first, then print the prescription.</StudioMessage>;
  const p = await store.clinic.getPatient(v.patientId);
  if (!p) notFound();
  const d = v.doctorLoginId ? await getDoctorDetails(ctx.tenant.id, v.doctorLoginId) : null;
  const site = ctx.tenant.site.published;
  const clinic = site?.displayName || ctx.tenant.brandName;
  const date = niceDate(istParts(v.signedAt ?? v.updatedAt).date);
  const lines = v.notes.rx ?? [];
  const age = ageOf(p);
  await audit(ctx.tenant.id, loginActor(ctx.login), `Opened the prescription of ${p.code} to print`);
  return (
    <main className="mx-auto flex max-w-[720px] flex-col gap-5 bg-white p-8 text-[15px] text-ink print:p-0">
      <div className="flex items-center justify-between print:hidden">
        <a href="/studio/doctor" className="text-sm">← Doctor&apos;s list</a>
        <PrintButton label="Print prescription" />
      </div>
      <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-ink pb-3">
        <div>
          <p className="font-serif text-2xl">{clinic}</p>
          <p className="text-sm text-body">{[site?.address, site?.area, site?.city].filter(Boolean).join(", ") || ctx.tenant.location}</p>
          <p className="text-sm text-body">{site?.phone || ctx.tenant.contactNumber}</p>
        </div>
        <div className="text-right text-sm">
          {d ? <><p className="font-semibold">{d.name}</p>{d.qualifications && <p>{d.qualifications}</p>}{d.regNo && <p>Reg. {d.regNo}</p>}</> : <p className="text-muted">Doctor&apos;s details not added</p>}
        </div>
      </header>
      <div className="flex flex-wrap justify-between gap-2 text-sm">
        <span><strong>{p.name}</strong>{age ? `, ${age}` : ""}{p.gender ? ` ${p.gender.slice(0, 1).toUpperCase()}` : ""} · {p.code}</span>
        <span>Date: {date}</span>
      </div>
      {p.medicalAlerts && <p className="text-sm"><strong>Alerts:</strong> {p.medicalAlerts}</p>}
      {v.notes.diagnosis && <p className="text-sm"><strong>Diagnosis:</strong> {v.notes.diagnosis}</p>}
      <p className="font-serif text-3xl leading-none">℞</p>
      {lines.length ? (
        <ol className="flex list-decimal flex-col gap-2 pl-6">
          {lines.map((l, i) => (
            <li key={i}><strong>{l.medicine}</strong>{l.dose ? ` ${l.dose}` : ""}{l.when ? ` · ${l.when}` : ""}{l.days ? ` · ${l.days} days` : ""}{l.note ? ` · ${l.note}` : ""}</li>
          ))}
        </ol>
      ) : <p className="text-muted">No medicines prescribed.</p>}
      {v.notes.advice && <p><strong>Advice:</strong> {v.notes.advice}</p>}
      {v.plan && <p className="text-sm"><strong>Next:</strong> {v.plan}</p>}
      <footer className="mt-10 flex justify-end">
        <div className="text-center text-sm"><div className="h-12" /><div className="border-t border-ink px-8 pt-1">{d?.name ?? "Doctor"}&apos;s signature</div><p className="mt-1 text-xs text-muted">Signed in Radana on {date}</p></div>
      </footer>
    </main>
  );
}

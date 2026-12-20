import { clinicAbilityPage } from "@/lib/clinic/page";
import { searchPatients, ageOf, genderShort } from "@/lib/clinic/patients";
import Shell from "@/components/clinic/Shell";
import { featureOn } from "@/lib/features";
import PatientForm from "@/components/clinic/PatientForm";
import StudioMessage from "@/components/studio/Message";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false }, title: "Patients · Radana Clinic" };

export default async function Patients({ searchParams }: { searchParams: { q?: string; add?: string } }) {
  const { ctx, error, canSwitch } = await clinicAbilityPage("patients");
  if (!ctx) return <StudioMessage title="Not available">{error}</StudioMessage>;
  const q = (searchParams.q ?? "").slice(0, 60);
  const list = await searchPatients(ctx, q);
  const canImport = ctx.membership.role === "owner" && (await featureOn("patient_import"));
  return (
    <Shell ctx={ctx} active="patients" canSwitch={canSwitch}>
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-serif text-3xl">Patients</h1>
          <div className="flex flex-wrap gap-2">
            {canImport && <a className="btn-ghost" href="/studio/patients/import">Import from Excel</a>}
            <a className="btn-primary" href="/studio/patients?add=1">+ Add patient</a>
          </div>
        </div>
        {searchParams.add && <section className="card max-w-xl p-5"><h2 className="mb-3 text-lg font-semibold">New patient</h2><PatientForm /></section>}
        <form className="flex max-w-xl gap-2" action="/studio/patients">
          <label className="sr-only" htmlFor="q">Search</label>
          <input id="q" name="q" defaultValue={q} className="field" placeholder="Name, mobile or P-number" />
          <button className="btn-ghost">Search</button>
        </form>
        <section className="card overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="text-xs text-muted"><tr><th className="p-3">Code</th><th className="p-3">Name</th><th className="p-3">Age</th><th className="p-3">Mobile</th><th className="p-3">Added</th></tr></thead>
            <tbody>
              {list.map((p) => (
                <tr key={p.id} className="border-t border-line-soft">
                  <td className="p-3 text-muted">{p.code}</td>
                  <td className="p-3"><a className="font-semibold" href={`/studio/patients/${p.id}`}>{p.name}</a>{p.medicalAlerts && <span className="pill ml-2 bg-danger-tint text-danger-text">alert</span>}</td>
                  <td className="p-3">{[ageOf(p), genderShort(p.gender)].filter(Boolean).join(" ")}</td>
                  <td className="p-3">{p.phone.replace("+91", "")}</td>
                  <td className="p-3 text-muted">{new Date(p.createdAt).toLocaleDateString("en-IN")}</td>
                </tr>
              ))}
              {list.length === 0 && <tr><td colSpan={5} className="p-5 text-body">{q ? "No patients match." : "No patients yet. Add one, or book from the Today screen."}</td></tr>}
            </tbody>
          </table>
        </section>
        {list.length === 50 && <p className="text-xs text-muted">Showing the 50 newest. Search to find others.</p>}
      </div>
    </Shell>
  );
}

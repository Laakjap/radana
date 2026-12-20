import { notFound } from "next/navigation";
import { clinicAbilityPage } from "@/lib/clinic/page";
import { featureOn } from "@/lib/features";
import Shell from "@/components/clinic/Shell";
import ImportClient from "@/components/clinic/ImportClient";
import StudioMessage from "@/components/studio/Message";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false }, title: "Import patients · Radana Clinic" };

export default async function ImportPatients() {
  if (!(await featureOn("patient_import"))) notFound();
  const { ctx, error, canSwitch } = await clinicAbilityPage("settings");
  if (!ctx) return <StudioMessage title="Not available">{error}</StudioMessage>;
  return (
    <Shell ctx={ctx} active="patients" canSwitch={canSwitch}>
      <div className="flex max-w-4xl flex-col gap-5">
        <a href="/studio/patients" className="text-sm">← Patients</a>
        <div>
          <h1 className="font-serif text-3xl">Import patients</h1>
          <p className="mt-1 text-sm text-body">Bring your patient list from Excel, Google Sheets or old software. In Excel: File → Save as → <strong>CSV</strong>. In Google Sheets: File → Download → CSV.</p>
        </div>
        <ImportClient />
      </div>
    </Shell>
  );
}

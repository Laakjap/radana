import { clinicAbilityPage } from "@/lib/clinic/page";
import { store } from "@/lib/store";
import Shell from "@/components/clinic/Shell";
import { NewBill } from "@/components/clinic/BillClient";
import StudioMessage from "@/components/studio/Message";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false }, title: "New bill · Radana Clinic" };

// From the doctor's handoff (?visit=) or for any patient at the desk (?patient=).
export default async function NewBillPage({ searchParams }: { searchParams: { visit?: string; patient?: string } }) {
  const { ctx, error, canSwitch } = await clinicAbilityPage("desk");
  if (!ctx) return <StudioMessage title="Not available">{error}</StudioMessage>;
  const visit = searchParams.visit ? await store.clinic.getVisit(searchParams.visit) : null;
  if (visit && visit.tenantId !== ctx.tenant.id) return <StudioMessage title="Not found">That visit isn&apos;t in this clinic.</StudioMessage>;
  if (visit) {
    const existing = await store.clinic.getInvoiceByVisit(visit.id);
    if (existing) return <StudioMessage title="Already billed">This visit already has bill {existing.number}. <a href={`/studio/bill/${existing.id}`}>Open it</a></StudioMessage>;
  }
  const p = await store.clinic.getPatient(visit?.patientId ?? searchParams.patient ?? "");
  if (!p || p.tenantId !== ctx.tenant.id) return <StudioMessage title="Not found">Choose a patient first. <a href="/studio/patients">Patients</a></StudioMessage>;
  const prices = (await store.clinic.listPriceItems(ctx.tenant.id)).filter((x) => x.active);
  return (
    <Shell ctx={ctx} active="money" guide="bill" canSwitch={canSwitch}>
      <a href={`/studio/patients/${p.id}`} className="mb-3 inline-block text-sm no-underline">← Back to {p.name}</a>
      <NewBill
        patient={{ id: p.id, name: p.name, code: p.code }} visitId={visit?.id ?? null}
        prices={prices.map((x) => ({ id: x.id, name: x.name, category: x.category, paise: x.pricePaise, taxPct: x.taxPct }))}
        canEditPrices={ctx.membership.role === "owner"}
        initial={(visit?.items ?? []).map((i) => ({ priceItemId: i.priceItemId, name: i.name, qty: i.qty, price: String(i.pricePaise / 100), taxPct: i.taxPct, tooth: i.tooth }))}
      />
    </Shell>
  );
}

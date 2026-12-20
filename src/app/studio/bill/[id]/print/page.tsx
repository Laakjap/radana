import { notFound } from "next/navigation";
import { clinicAbilityPage } from "@/lib/clinic/page";
import { featureOn } from "@/lib/features";
import { billView, METHOD_LABEL } from "@/lib/clinic/billing";
import { formatRupees } from "@/lib/clinic/settings";
import { publicName } from "@/lib/tenants";
import { HttpError } from "@/lib/auth/errors";
import PrintButton from "@/components/PrintButton";
import StudioMessage from "@/components/studio/Message";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false }, title: "Print bill · Radana Clinic" };

const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium" });

// A paper copy of a bill for patients who want one. Reception and the owner.
// Inside Studio, so printing never changes the receipt link already sent to the patient.
export default async function PrintBill({ params }: { params: { id: string } }) {
  if (!(await featureOn("print_bill"))) notFound();
  const { ctx, error } = await clinicAbilityPage("desk");
  if (!ctx) return <StudioMessage title="Not available">{error}</StudioMessage>;
  let v;
  try { v = await billView(ctx, params.id); } catch (e) { if (e instanceof HttpError) notFound(); throw e; }
  const { invoice: b, payments, patient } = v;
  const site = ctx.tenant.site.published ?? ctx.tenant.site.draft;
  const due = b.totalPaise - b.paidPaise;
  return (
    <main className="mx-auto flex max-w-[640px] flex-col gap-4 bg-white p-8 text-ink print:p-0">
      <div className="flex items-center justify-between print:hidden">
        <a href={`/studio/bill/${b.id}`} className="text-sm">← Back to the bill</a>
        <PrintButton label="Print bill" />
      </div>
      <header className="border-b-2 border-ink pb-3">
        <p className="font-serif text-2xl">{publicName(ctx.tenant)}</p>
        <p className="text-sm text-body">{[site?.address, site?.area, site?.city].filter(Boolean).join(", ") || ctx.tenant.location}{(site?.phone || ctx.tenant.contactNumber) ? ` · ${site?.phone || ctx.tenant.contactNumber}` : ""}</p>
      </header>
      <div className="flex flex-wrap justify-between gap-2 text-sm">
        <span>Bill <strong>{b.number}</strong> · {patient.name} · {patient.code}</span>
        <span>{day(b.createdAt)}</span>
      </div>
      {b.status === "void" && <p className="font-semibold text-danger-text">CANCELLED</p>}
      <table className="w-full text-sm">
        <thead><tr className="text-left text-xs text-muted"><th className="py-1">ITEM</th><th className="py-1 text-right">AMOUNT</th></tr></thead>
        <tbody>
          {b.lines.map((l, i) => <tr key={i} className="border-t border-line-soft"><td className="py-2">{l.name}{l.qty > 1 ? ` × ${l.qty}` : ""}</td><td className="py-2 text-right tabular-nums">{formatRupees(l.pricePaise * l.qty)}</td></tr>)}
          {b.discountPaise > 0 && <tr className="border-t border-line-soft"><td className="py-2">Discount</td><td className="py-2 text-right">−{formatRupees(b.discountPaise)}</td></tr>}
          {b.taxPaise > 0 && <tr className="border-t border-line-soft"><td className="py-2">GST</td><td className="py-2 text-right">{formatRupees(b.taxPaise)}</td></tr>}
          <tr className="border-t border-ink font-semibold"><td className="py-2">Total</td><td className="py-2 text-right tabular-nums">{formatRupees(b.totalPaise)}</td></tr>
          {payments.map((p) => <tr key={p.id}><td className="py-1 text-body">Paid by {METHOD_LABEL[p.method]}, {day(p.at)}</td><td className="py-1 text-right tabular-nums">{formatRupees(p.amountPaise)}</td></tr>)}
          <tr className="border-t border-ink font-semibold"><td className="py-2">{due > 0 ? "Balance due" : "Paid in full"}</td><td className="py-2 text-right tabular-nums">{due > 0 ? formatRupees(due) : ""}</td></tr>
        </tbody>
      </table>
      <p className="mt-6 text-xs text-muted">Thank you. Bill from {publicName(ctx.tenant)}, made with Radana.</p>
    </main>
  );
}

import { clinicAbilityPage } from "@/lib/clinic/page";
import { billView, METHOD_LABEL } from "@/lib/clinic/billing";
import { formatRupees } from "@/lib/clinic/settings";
import { HttpError } from "@/lib/auth/errors";
import Shell from "@/components/clinic/Shell";
import { TakePayment } from "@/components/clinic/BillClient";
import { featureOn } from "@/lib/features";
import StudioMessage from "@/components/studio/Message";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false }, title: "Bill · Radana Clinic" };

export default async function BillPage({ params, searchParams }: { params: { id: string }; searchParams: { new?: string } }) {
  const { ctx, error, canSwitch } = await clinicAbilityPage("desk");
  if (!ctx) return <StudioMessage title="Not available">{error}</StudioMessage>;
  let view;
  try { view = await billView(ctx, params.id); } catch (e) { if (e instanceof HttpError) return <StudioMessage title="Not found">That bill isn&apos;t in this clinic.</StudioMessage>; throw e; }
  const { invoice: b, payments, patient: p } = view;
  const due = b.totalPaise - b.paidPaise;
  const printOn = await featureOn("print_bill");
  return (
    <Shell ctx={ctx} active="money" guide="bill" canSwitch={canSwitch}>
      <div className="flex flex-col gap-5">
        <a href="/studio/money" className="text-sm">← Bills and dues</a>
        {searchParams.new && <p className="max-w-3xl rounded-xl bg-[#E4EEE6] p-3 text-sm text-[#24563A]">Bill {b.number} made. Take payment below, then send the receipt.</p>}
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
          <section className="card flex w-full max-w-2xl flex-col gap-3 p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h1 className="font-serif text-3xl">Bill {b.number}</h1>
              <span className={`pill ${b.status === "paid" ? "bg-[#E4EEE6] text-[#24563A]" : b.status === "void" ? "bg-danger-tint text-danger-text" : "bg-gold-tint text-gold-text"}`}>{b.status === "paid" ? "Paid" : b.status === "void" ? "Cancelled" : `${formatRupees(due)} due`}</span>
            </div>
            <p className="text-sm text-body"><a href={`/studio/patients/${p.id}`}>{p.name}</a> · {p.code} · {new Date(b.createdAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })}</p>
            {b.status === "void" && <p className="text-sm text-danger-text">Cancelled: {b.voidReason}</p>}
            <table className="w-full text-left text-sm">
              <tbody>
                {b.lines.map((l, i) => <tr key={i} className="border-t border-line-soft"><td className="py-2">{l.name}{l.tooth ? ` · ${l.tooth}` : ""}{l.qty > 1 ? ` × ${l.qty}` : ""}</td><td className="py-2 text-right tabular-nums">{formatRupees(l.pricePaise * l.qty)}</td></tr>)}
                {b.discountPaise > 0 && <tr className="border-t border-line-soft"><td className="py-2">Discount</td><td className="py-2 text-right tabular-nums">−{formatRupees(b.discountPaise)}</td></tr>}
                {b.taxPaise > 0 && <tr className="border-t border-line-soft"><td className="py-2">GST</td><td className="py-2 text-right tabular-nums">{formatRupees(b.taxPaise)}</td></tr>}
                <tr className="border-t border-line font-semibold"><td className="py-2">Total</td><td className="py-2 text-right tabular-nums">{formatRupees(b.totalPaise)}</td></tr>
                {payments.map((x) => <tr key={x.id} className="text-body"><td className="py-1">Paid {METHOD_LABEL[x.method]}{x.reference ? ` · ${x.reference}` : ""} · {new Date(x.at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}</td><td className="py-1 text-right tabular-nums">−{formatRupees(x.amountPaise)}</td></tr>)}
                {b.status !== "void" && <tr className="border-t border-line text-lg font-semibold"><td className="py-2">Due</td><td className="py-2 text-right tabular-nums">{formatRupees(due)}</td></tr>}
              </tbody>
            </table>
          </section>
          {b.status !== "void" && <div className="w-full lg:w-96"><TakePayment id={b.id} duePaise={due} phone={p.phone} isOwner={ctx.membership.role === "owner"} canCancel={b.paidPaise === 0} printOn={printOn} /></div>}
        </div>
      </div>
    </Shell>
  );
}

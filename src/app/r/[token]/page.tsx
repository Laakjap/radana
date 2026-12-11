import { receiptByToken, METHOD_LABEL } from "@/lib/clinic/billing";
import { formatRupees } from "@/lib/clinic/settings";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false }, title: "Receipt" };

// The receipt a patient opens from WhatsApp. The link is the key; nothing else is shown.
export default async function Receipt({ params }: { params: { token: string } }) {
  const r = await receiptByToken(params.token);
  if (!r) return <main className="mx-auto max-w-md px-6 py-20 text-center text-body">This receipt link isn&apos;t valid any more. Ask the clinic for a new one.</main>;
  const b = r.invoice;
  const due = b.totalPaise - b.paidPaise;
  return (
    <main className="min-h-screen bg-paper px-4 py-10">
      <div className="card mx-auto flex max-w-md flex-col gap-4 p-6">
        <div>
          <h1 className="font-serif text-2xl">{r.clinic.name}</h1>
          <p className="text-sm text-body">{r.clinic.address}{r.clinic.phone ? ` · ${r.clinic.phone}` : ""}</p>
        </div>
        <div className="flex justify-between text-sm"><span>Receipt {b.number} · {r.patientFirstName}</span><span>{new Date(b.createdAt).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium" })}</span></div>
        <table className="w-full text-sm">
          <tbody>
            {b.lines.map((l, i) => <tr key={i} className="border-t border-line-soft"><td className="py-2">{l.name}{l.qty > 1 ? ` × ${l.qty}` : ""}</td><td className="py-2 text-right tabular-nums">{formatRupees(l.pricePaise * l.qty)}</td></tr>)}
            {b.discountPaise > 0 && <tr className="border-t border-line-soft"><td className="py-2">Discount</td><td className="py-2 text-right">−{formatRupees(b.discountPaise)}</td></tr>}
            {b.taxPaise > 0 && <tr className="border-t border-line-soft"><td className="py-2">GST</td><td className="py-2 text-right">{formatRupees(b.taxPaise)}</td></tr>}
            <tr className="border-t border-line font-semibold"><td className="py-2">Total</td><td className="py-2 text-right tabular-nums">{formatRupees(b.totalPaise)}</td></tr>
            {r.payments.map((p) => <tr key={p.id}><td className="py-1 text-body">Paid by {METHOD_LABEL[p.method]}, {new Date(p.at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}</td><td className="py-1 text-right tabular-nums">{formatRupees(p.amountPaise)}</td></tr>)}
            <tr className="border-t border-line font-semibold"><td className="py-2">{due ? "Balance due" : "Paid in full"}</td><td className="py-2 text-right tabular-nums">{due ? formatRupees(due) : ""}</td></tr>
          </tbody>
        </table>
        <p className="text-xs text-muted">Receipt from {r.clinic.name}, made with Radana.</p>
      </div>
    </main>
  );
}

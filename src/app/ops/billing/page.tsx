import Link from "next/link";
import OpsShell from "@/components/ops/Shell";
import { requireOps } from "@/lib/auth/ops";
import { store } from "@/lib/store";
import { publicName } from "@/lib/tenants";
import { inr, planLabel } from "@/lib/plans";
import { isDemoTenant } from "@/lib/demo-guard";
import { allBilling, billState, monthlyPrice, reminderLink, BILL_LABEL, GST_PCT, PAY_METHODS, type ClinicBilling } from "@/lib/ops/billing";
import { recordSubscriptionPayment, grantFreeMonths } from "../actions";

export const dynamic = "force-dynamic";

const PILL: Record<string, string> = {
  paid: "bg-teal-tint text-teal-deep", due_soon: "bg-navy-tint text-navy-deep", overdue: "bg-danger-tint text-danger-text",
  not_started: "bg-gold-tint text-gold-text", no_charge: "bg-line-soft text-[#475569]",
};
const ORDER = { overdue: 0, not_started: 1, due_soon: 2, paid: 3, no_charge: 4 } as const;
const d = (ymd: string | null) => (ymd ? new Date(`${ymd}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—");
const METHOD: Record<string, string> = { upi: "UPI", bank: "Bank transfer", card: "Card", cash: "Cash", free: "Free months" };

export default async function Billing({ searchParams }: { searchParams: { error?: string; ok?: string } }) {
  await requireOps();
  const now = new Date();
  const [tenants, billing] = await Promise.all([store.listTenants(), allBilling()]);
  const rows = [];
  for (const t of tenants) {
    if (await isDemoTenant(t.id)) continue;
    if (t.status !== "approved" && t.status !== "suspended" && !billing[t.id]) continue;
    const b: ClinicBilling = billing[t.id] ?? { priceInr: null, paidUntil: null, setupFeePaid: false, payments: [], note: "" };
    rows.push({ t, b, state: billState(t, b, now), price: monthlyPrice(t, b) });
  }
  rows.sort((a, b) => ORDER[a.state] - ORDER[b.state] || a.t.brandName.localeCompare(b.t.brandName));
  const payments = rows.flatMap(({ t, b }) => b.payments.map((p) => ({ ...p, clinic: publicName(t), id2: t.id }))).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 25);
  const mrr = rows.filter((r) => r.t.status === "approved").reduce((s, r) => s + r.price, 0);
  const month = now.toISOString().slice(0, 7);
  const thisMonth = payments.filter((p) => p.at.startsWith(month)).reduce((s, p) => s + p.amountInr, 0);
  const overdue = rows.filter((r) => r.state === "overdue");

  return (
    <OpsShell active="/ops/billing">
      <div className="flex flex-col gap-6">
        <div>
          <h1 className="font-serif text-3xl">Billing</h1>
          <p className="text-sm text-muted">What each clinic pays Radana. Record a UPI or bank payment and &quot;paid until&quot; moves forward. Prices are before {GST_PCT}% GST.</p>
        </div>
        {searchParams.error && <p role="alert" className="rounded-xl bg-danger-tint p-3 text-sm text-danger-text">{searchParams.error}</p>}
        {searchParams.ok && <p role="status" className="rounded-xl bg-teal-tint p-3 text-sm text-teal-deep">Saved.</p>}

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="card p-4"><p className="text-xs font-semibold uppercase text-muted">MRR</p><p className="mt-1 font-serif text-3xl text-ink">{inr(mrr)}</p><p className="text-xs text-muted">+ GST {inr(Math.round((mrr * GST_PCT) / 100))}</p></div>
          <div className="card p-4"><p className="text-xs font-semibold uppercase text-muted">Collected this month</p><p className="mt-1 font-serif text-3xl text-ink">{inr(thisMonth)}</p></div>
          <div className="card p-4"><p className="text-xs font-semibold uppercase text-muted">Overdue</p><p className="mt-1 font-serif text-3xl text-ink">{overdue.length}</p><p className="text-xs text-muted">{inr(overdue.reduce((s, r) => s + r.price, 0))} a month</p></div>
          <div className="card p-4"><p className="text-xs font-semibold uppercase text-muted">Clinics billed</p><p className="mt-1 font-serif text-3xl text-ink">{rows.length}</p></div>
        </div>

        <div className="card overflow-x-auto">
          <table className="w-full min-w-[980px] text-sm">
            <thead>
              <tr className="border-b border-line-soft text-left text-xs font-bold text-muted">
                <th className="px-5 py-3">CLINIC</th><th className="p-3">PLAN</th><th className="p-3 text-right">MONTHLY</th><th className="p-3">PAID UNTIL</th><th className="p-3">STATE</th><th className="p-3">LAST PAYMENT</th><th className="p-3">ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && <tr><td colSpan={7} className="p-6 text-muted">No approved clinics yet. Approve one in Clinics and it appears here.</td></tr>}
              {rows.map(({ t, b, state, price }) => {
                const wa = state !== "no_charge" ? reminderLink(t, b, now) : null;
                const last = b.payments[0];
                return (
                  <tr key={t.id} className="border-b border-paper align-top last:border-0">
                    <td className="px-5 py-3"><Link href={`/ops/clinics/${t.id}?tab=billing`} className="font-semibold text-ink">{publicName(t)}</Link>{b.note && <div className="text-xs text-muted">{b.note}</div>}</td>
                    <td className="p-3">{planLabel(t.plan)}{t.status === "suspended" && <div className="text-xs text-muted">suspended</div>}</td>
                    <td className="p-3 text-right tabular-nums">{inr(price)}{b.priceInr !== null && <div className="text-xs text-muted">special price</div>}</td>
                    <td className="p-3">{d(b.paidUntil)}</td>
                    <td className="p-3"><span className={`pill ${PILL[state]}`}>{BILL_LABEL[state]}</span></td>
                    <td className="p-3 text-muted">{last ? `${last.method === "free" ? "Free" : inr(last.amountInr)} · ${d(last.at.slice(0, 10))}` : "—"}</td>
                    <td className="p-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <details className="group">
                          <summary className="btn-ghost cursor-pointer list-none px-3 py-1.5 text-xs">Record payment</summary>
                          <form action={recordSubscriptionPayment} className="mt-2 grid w-72 gap-2 rounded-xl border border-line bg-white p-3">
                            <input type="hidden" name="id" value={t.id} />
                            <div className="grid grid-cols-2 gap-2">
                              <div><label className="label" htmlFor={`a-${t.id}`}>Amount (₹)</label><input id={`a-${t.id}`} name="amount" type="number" min="1" defaultValue={Math.round(price * (1 + GST_PCT / 100))} className="field" required /></div>
                              <div><label className="label" htmlFor={`m-${t.id}`}>Months</label><input id={`m-${t.id}`} name="months" type="number" min="1" max="24" defaultValue="1" className="field" required /></div>
                            </div>
                            <div><label className="label" htmlFor={`h-${t.id}`}>Paid by</label><select id={`h-${t.id}`} name="method" className="field" defaultValue="upi">{PAY_METHODS.filter((m) => m !== "free").map((m) => <option key={m} value={m}>{METHOD[m]}</option>)}</select></div>
                            <div><label className="label" htmlFor={`r-${t.id}`}>Reference</label><input id={`r-${t.id}`} name="ref" className="field" placeholder="UPI ref, optional" /></div>
                            <button className="btn-primary">Save payment</button>
                          </form>
                        </details>
                        <details>
                          <summary className="btn-ghost cursor-pointer list-none px-3 py-1.5 text-xs">Free months</summary>
                          <form action={grantFreeMonths} className="mt-2 grid w-64 gap-2 rounded-xl border border-line bg-white p-3">
                            <input type="hidden" name="id" value={t.id} />
                            <div><label className="label" htmlFor={`f-${t.id}`}>Months</label><input id={`f-${t.id}`} name="months" type="number" min="1" max="24" defaultValue="1" className="field" required /></div>
                            <div><label className="label" htmlFor={`w-${t.id}`}>Why</label><input id={`w-${t.id}`} name="reason" className="field" placeholder="Pilot clinic, goodwill…" required /></div>
                            <button className="btn-primary">Give free months</button>
                          </form>
                        </details>
                        {wa && <a href={wa} target="_blank" rel="noopener" className="text-xs font-semibold no-underline">WhatsApp reminder ↗</a>}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <section className="card p-5">
          <h2 className="text-lg font-semibold text-ink">Recent payments</h2>
          {payments.length === 0 ? <p className="mt-2 text-sm text-muted">None recorded yet.</p> : (
            <ul className="mt-2 divide-y divide-line-soft text-sm">
              {payments.map((p) => (
                <li key={p.id} className="flex flex-wrap justify-between gap-2 py-2">
                  <span><Link href={`/ops/clinics/${p.id2}?tab=billing`} className="font-semibold">{p.clinic}</Link> · {METHOD[p.method]} · {p.months} month(s){p.ref && ` · ${p.ref}`}{p.note && ` · ${p.note}`}</span>
                  <span className="tabular-nums text-muted">{p.method === "free" ? "₹0" : inr(p.amountInr)} · {d(p.at.slice(0, 10))}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </OpsShell>
  );
}

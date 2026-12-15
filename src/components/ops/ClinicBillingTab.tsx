import { inr } from "@/lib/plans";
import { getBilling, billState, monthlyPrice, reminderLink, BILL_LABEL, GST_PCT, PAY_METHODS } from "@/lib/ops/billing";
import { clinicUsage, HEALTH_LABEL } from "@/lib/ops/metrics";
import { recordSubscriptionPayment, grantFreeMonths, saveBillingTerms } from "@/app/ops/actions";
import type { Tenant } from "@/lib/types";

const d = (ymd: string | null) => (ymd ? new Date(`${ymd}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—");
const METHOD: Record<string, string> = { upi: "UPI", bank: "Bank transfer", card: "Card", cash: "Cash", free: "Free months" };

/** Clinic page → "Billing and usage": what they pay Radana and how much they use it. */
export default async function ClinicBillingTab({ t }: { t: Tenant }) {
  const now = new Date();
  const b = await getBilling(t.id);
  const u = await clinicUsage(t, b, now);
  const price = monthlyPrice(t, b);
  const state = billState(t, b, now);
  const wa = state !== "no_charge" ? reminderLink(t, b, now) : null;
  const Stat = ({ k, v }: { k: string; v: string }) => <div><p className="text-xs font-semibold uppercase text-muted">{k}</p><p className="mt-1 font-serif text-2xl text-ink">{v}</p></div>;
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="card p-5">
        <h2 className="text-lg font-semibold text-ink">Usage</h2>
        <p className="text-sm text-muted">{HEALTH_LABEL[u.health]} · last active {u.lastActivityAt ? new Date(u.lastActivityAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "never"} · {u.logins} login(s)</p>
        <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
          {t.modules.tool ? (
            <>
              <Stat k="Appointments 7d" v={String(u.appointments7d)} />
              <Stat k="Visits signed 30d" v={String(u.visitsSigned30d)} />
              <Stat k="Billed 30d" v={inr(u.billed30dInr)} />
              <Stat k="Bills 30d" v={String(u.bills30d)} />
            </>
          ) : null}
          <Stat k="Website requests 30d" v={String(u.websiteRequests30d)} />
          {t.modules.tool && <Stat k="AI notes" v={u.aiNotesIncluded ? `${u.aiNotesThisMonth}/${u.aiNotesIncluded}` : "—"} />}
        </div>
      </section>

      <section className="card p-5">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-lg font-semibold text-ink">Subscription</h2>
          {wa && <a href={wa} target="_blank" rel="noopener" className="text-sm font-semibold no-underline">WhatsApp reminder ↗</a>}
        </div>
        <p className="text-sm text-muted">{BILL_LABEL[state]} · paid until {d(b.paidUntil)} · {inr(price)}/month + GST {inr(Math.round((price * GST_PCT) / 100))}{b.setupFeePaid ? " · setup fee paid" : ""}</p>
        <form action={recordSubscriptionPayment} className="mt-4 grid gap-3 sm:grid-cols-4">
          <input type="hidden" name="id" value={t.id} /><input type="hidden" name="back" value="clinic" />
          <div><label className="label" htmlFor="ba">Amount (₹)</label><input id="ba" name="amount" type="number" min="1" defaultValue={Math.round(price * (1 + GST_PCT / 100))} className="field" required /></div>
          <div><label className="label" htmlFor="bm">Months</label><input id="bm" name="months" type="number" min="1" max="24" defaultValue="1" className="field" required /></div>
          <div><label className="label" htmlFor="bh">Paid by</label><select id="bh" name="method" className="field">{PAY_METHODS.filter((m) => m !== "free").map((m) => <option key={m} value={m}>{METHOD[m]}</option>)}</select></div>
          <div><label className="label" htmlFor="br">Reference</label><input id="br" name="ref" className="field" /></div>
          <button className="btn-primary sm:col-span-4 sm:justify-self-start">Record payment</button>
        </form>
        <form action={grantFreeMonths} className="mt-4 flex flex-wrap items-end gap-3 border-t border-line-soft pt-4">
          <input type="hidden" name="id" value={t.id} /><input type="hidden" name="back" value="clinic" />
          <div className="w-24"><label className="label" htmlFor="fm">Free months</label><input id="fm" name="months" type="number" min="1" max="24" defaultValue="1" className="field" /></div>
          <div className="flex-1"><label className="label" htmlFor="fr">Why</label><input id="fr" name="reason" className="field" placeholder="Pilot clinic" required /></div>
          <button className="btn-ghost">Give free months</button>
        </form>
        <details className="mt-4 border-t border-line-soft pt-4">
          <summary className="cursor-pointer text-sm font-semibold">Special price, setup fee, paid-until fix</summary>
          <form action={saveBillingTerms} className="mt-3 grid gap-3 sm:grid-cols-2">
            <input type="hidden" name="id" value={t.id} /><input type="hidden" name="back" value="clinic" />
            <div><label className="label" htmlFor="sp">Monthly price before GST (blank = list price)</label><input id="sp" name="price" type="number" min="0" defaultValue={b.priceInr ?? ""} className="field" /></div>
            <div><label className="label" htmlFor="pu">Paid until</label><input id="pu" name="paidUntil" type="date" defaultValue={b.paidUntil ?? ""} className="field" /></div>
            <div className="sm:col-span-2"><label className="label" htmlFor="bn">Note</label><input id="bn" name="note" defaultValue={b.note} className="field" /></div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="setupFeePaid" defaultChecked={b.setupFeePaid} /> Setup fee paid</label>
            <button className="btn-ghost sm:justify-self-end">Save</button>
          </form>
        </details>
        {b.payments.length > 0 && (
          <ul className="mt-4 divide-y divide-line-soft border-t border-line-soft text-sm">
            {b.payments.slice(0, 12).map((p) => (
              <li key={p.id} className="flex justify-between gap-3 py-2"><span>{METHOD[p.method]} · {p.months} month(s){p.ref && ` · ${p.ref}`}{p.note && ` · ${p.note}`}</span><span className="tabular-nums text-muted">{p.method === "free" ? "₹0" : inr(p.amountInr)} · {d(p.at.slice(0, 10))}</span></li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

import { clinicAbilityPage } from "@/lib/clinic/page";
import { moneyDay, METHOD_LABEL } from "@/lib/clinic/billing";
import { formatRupees } from "@/lib/clinic/settings";
import { addDays, dayLabel, istDate } from "@/lib/clinic/time";
import Shell from "@/components/clinic/Shell";
import StudioMessage from "@/components/studio/Message";
import type { PayMethod } from "@/lib/clinic/types";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false }, title: "Bills and dues · Radana Clinic" };

export default async function Money({ searchParams }: { searchParams: { date?: string } }) {
  const { ctx, error, canSwitch } = await clinicAbilityPage("desk");
  if (!ctx) return <StudioMessage title="Not available">{error}</StudioMessage>;
  const m = await moneyDay(ctx, searchParams.date);
  const today = istDate();
  const dueTotal = m.dues.reduce((s, d) => s + d.duePaise, 0);
  return (
    <Shell ctx={ctx} active="money" canSwitch={canSwitch}>
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-serif text-3xl">Bills and dues · {m.date === today ? "Today" : dayLabel(m.date)}</h1>
          <div className="flex gap-2">
            <a className="btn-ghost" href={`/studio/money?date=${addDays(m.date, -1)}`} aria-label="Previous day">←</a>
            {m.date !== today && <a className="btn-ghost" href="/studio/money">Today</a>}
            <a className="btn-ghost" href={`/studio/money?date=${addDays(m.date, 1)}`} aria-label="Next day">→</a>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="card p-4"><span className="text-sm text-body">Collected</span><strong className="block font-serif text-3xl font-medium">{formatRupees(m.collectedPaise)}</strong></div>
          {(Object.keys(m.byMethod) as PayMethod[]).map((k) => <div key={k} className="card p-4"><span className="text-sm text-body">{METHOD_LABEL[k]}</span><strong className="block text-xl tabular-nums">{formatRupees(m.byMethod[k])}</strong></div>)}
        </div>
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
          <section className="card flex-1 overflow-x-auto p-5">
            <h2 className="mb-2 text-lg font-semibold">Bills made</h2>
            <table className="w-full min-w-[480px] text-left text-sm">
              <tbody>
                {m.bills.map((b) => (
                  <tr key={b.id} className="border-t border-line-soft">
                    <td className="py-2"><a href={`/studio/bill/${b.id}`} className="font-semibold">{b.number}</a></td>
                    <td className="py-2">{b.patient?.name} <span className="text-muted">{b.patient?.code}</span></td>
                    <td className="py-2 text-right tabular-nums">{formatRupees(b.totalPaise)}</td>
                    <td className="py-2 text-right text-xs">{b.status === "void" ? "Cancelled" : b.status === "paid" ? "Paid" : `${formatRupees(b.totalPaise - b.paidPaise)} due`}</td>
                  </tr>
                ))}
                {m.bills.length === 0 && <tr><td className="py-3 text-body">No bills this day.</td></tr>}
              </tbody>
            </table>
          </section>
          <section className="card w-full p-5 lg:w-[420px]">
            <h2 className="mb-2 text-lg font-semibold">Patients with dues <span className="text-sm font-normal text-muted">{formatRupees(dueTotal)} in all</span></h2>
            <ul className="flex flex-col">
              {m.dues.map((d) => (
                <li key={d.id} className="flex justify-between gap-2 border-t border-line-soft py-2 text-sm">
                  <span><a href={`/studio/bill/${d.id}`}>{d.patient?.name}</a> <span className="text-muted">{d.number}</span></span>
                  <span className="font-semibold tabular-nums text-gold-text">{formatRupees(d.duePaise)}</span>
                </li>
              ))}
              {m.dues.length === 0 && <li className="text-sm text-body">Nothing due.</li>}
            </ul>
          </section>
        </div>
      </div>
    </Shell>
  );
}

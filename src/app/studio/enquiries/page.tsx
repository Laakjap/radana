import { notFound } from "next/navigation";
import { clinicAbilityPage } from "@/lib/clinic/page";
import { featureOn } from "@/lib/features";
import { funnel, PERIODS, type Period } from "@/lib/clinic/funnel";
import Shell from "@/components/clinic/Shell";
import StudioMessage from "@/components/studio/Message";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false }, title: "Enquiries · Radana Clinic" };

const PERIOD_LABEL: Record<Period, string> = { week: "7 days", month: "30 days", quarter: "90 days" };
const KIND_LABEL = { request: "Website request", no_show: "Missed visit", next_visit: "Next visit due" } as const;

export default async function Enquiries({ searchParams }: { searchParams: { p?: string } }) {
  if (!(await featureOn("funnel"))) notFound();
  const { ctx, error, canSwitch } = await clinicAbilityPage("settings");
  if (!ctx) return <StudioMessage title="Not available">{error}</StudioMessage>;
  const f = await funnel(ctx, searchParams.p);
  const top = Math.max(1, ...f.stages.map((s) => s.value));
  const wa = (phone: string) => { const d = phone.replace(/\D/g, "").slice(-10); return d.length === 10 ? `https://wa.me/91${d}` : null; };
  return (
    <Shell ctx={ctx} active="enquiries" canSwitch={canSwitch}>
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-serif text-3xl">Enquiries</h1>
            <p className="text-sm text-body">Where patients come from, how many get booked and come in, and who to call. Last {PERIOD_LABEL[f.period]}.</p>
          </div>
          <nav className="flex gap-1.5" aria-label="Period">
            {(Object.keys(PERIODS) as Period[]).map((k) => (
              <a key={k} href={`/studio/enquiries?p=${k}`} aria-current={f.period === k ? "page" : undefined}
                className={`rounded-full border px-3.5 py-1.5 text-sm no-underline ${f.period === k ? "border-ink bg-ink text-white" : "border-line bg-white text-body"}`}>{PERIOD_LABEL[k]}</a>
            ))}
          </nav>
        </div>

        <section className="card flex flex-col gap-3 p-5">
          <h2 className="text-lg font-semibold">From enquiry to bill</h2>
          {f.stages.map((s) => (
            <div key={s.label} className="grid grid-cols-[150px_1fr_56px] items-center gap-3 text-sm sm:grid-cols-[190px_1fr_64px]">
              <span><span className="font-medium text-ink">{s.label}</span><span className="block text-xs text-muted">{s.note}</span></span>
              <span className="h-7 rounded-lg bg-navy-tint" aria-hidden><span className="block h-7 rounded-lg bg-navy" style={{ width: `${Math.round((s.value / top) * 100)}%` }} /></span>
              <strong className="text-right tabular-nums">{s.value}</strong>
            </div>
          ))}
          <p className="text-sm text-body">{f.requestsOpen} website request(s) still not booked · {f.noShows} missed visit(s) · {f.cancelled} cancelled.</p>
        </section>

        <div className="grid gap-5 lg:grid-cols-2">
          <section className="card flex flex-col gap-2 p-5">
            <h2 className="text-lg font-semibold">Where appointments came from</h2>
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted"><tr><th className="py-1.5">SOURCE</th><th className="py-1.5 text-right">BOOKED</th><th className="py-1.5 text-right">CAME</th></tr></thead>
              <tbody>
                {f.sources.map((s) => (
                  <tr key={s.source} className="border-t border-line-soft"><td className="py-2">{s.label}</td><td className="py-2 text-right tabular-nums">{s.booked}</td><td className="py-2 text-right tabular-nums">{s.came}{s.rate !== null ? ` (${s.rate}%)` : ""}</td></tr>
                ))}
              </tbody>
            </table>
            <p className="text-xs text-muted">Phone calls count when reception books them. Missed calls show here once the AI receptionist is live.</p>
          </section>

          <section className="card flex flex-col gap-2 p-5">
            <h2 className="text-lg font-semibold">Follow up today ({f.follow.length})</h2>
            {f.follow.length === 0 ? <p className="text-sm text-muted">Nobody to chase. Every request is booked and every next visit is on the calendar.</p> : (
              <ul className="divide-y divide-line-soft text-sm">
                {f.follow.map((x, i) => (
                  <li key={i} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span><a href={x.href} className="font-semibold text-ink no-underline">{x.patientName}</a> <span className="text-xs text-muted">· {KIND_LABEL[x.kind]}</span><span className="block text-xs text-body">{x.detail}</span></span>
                    {wa(x.phone) ? <a href={wa(x.phone)!} target="_blank" rel="noopener" className="text-sm font-semibold no-underline">WhatsApp</a> : <span className="text-xs text-muted">no mobile</span>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </Shell>
  );
}

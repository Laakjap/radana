import { clinicAbilityPage } from "@/lib/clinic/page";
import { ownerSummary, setupChecklist, PERIOD_LABEL, type Period } from "@/lib/clinic/owner";
import { formatRupees } from "@/lib/clinic/settings";
import Shell from "@/components/clinic/Shell";
import AutoRefresh from "@/components/clinic/AutoRefresh";
import StudioMessage from "@/components/studio/Message";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false }, title: "Overview · Radana Clinic" };

export default async function OwnerOverview({ searchParams }: { searchParams: { p?: string } }) {
  const { ctx, error, canSwitch } = await clinicAbilityPage("settings");
  if (!ctx) return <StudioMessage title="Not available">{error}</StudioMessage>;
  const [s, todo] = await Promise.all([ownerSummary(ctx, searchParams.p), setupChecklist(ctx)]);
  const maxSource = Math.max(1, ...s.sources.map((x) => x.n));
  const kpis = [
    { label: "Collected", value: formatRupees(s.collectedPaise), sub: `Billed ${formatRupees(s.billedPaise)}`, tone: "text-body" },
    { label: "Due from patients", value: formatRupees(s.duePaise), sub: `${s.duePatients} patient${s.duePatients === 1 ? "" : "s"} with a balance`, tone: s.duePaise ? "text-gold-text" : "text-body" },
    { label: "Patients seen", value: String(s.seen), sub: `${s.newPatients} new · ${s.walkIns} walk-in${s.walkIns === 1 ? "" : "s"}`, tone: "text-body" },
    { label: "No-shows", value: String(s.noShows), sub: `${s.noShowRate}% of ${s.appointments} booked`, tone: s.noShows ? "text-danger-text" : "text-body" },
  ];
  return (
    <Shell ctx={ctx} active="owner" canSwitch={canSwitch}>
      <AutoRefresh seconds={120} />
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-serif text-3xl">{PERIOD_LABEL[s.period]} at {ctx.tenant.site.published?.displayName || ctx.tenant.brandName}</h1>
          <nav className="flex gap-2" aria-label="Period">
            {(Object.keys(PERIOD_LABEL) as Period[]).map((p) => (
              <a key={p} href={`/studio/owner?p=${p}`} aria-current={s.period === p ? "page" : undefined}
                className={`rounded-full border px-4 py-2 text-sm font-semibold no-underline ${s.period === p ? "border-ink bg-ink text-white" : "border-line bg-white text-ink"}`}>{PERIOD_LABEL[p]}</a>
            ))}
          </nav>
        </div>
        <section className="grid gap-3 sm:grid-cols-3" aria-label="Open another screen">
          {[
            ["/studio/today", "Reception desk", "Today's calendar, walk-ins, website requests, bills"],
            ["/studio/doctor", "Doctors' lists", "Every doctor's patients today; open any visit's notes"],
            ["/studio/settings", "Team logins", "Give reception and doctors their own sign-in"],
          ].map(([href, t, sub]) => (
            <a key={href} href={href} className="card flex flex-col gap-0.5 p-4 no-underline hover:border-ink">
              <strong className="text-ink">{t} →</strong><span className="text-xs text-body">{sub}</span>
            </a>
          ))}
        </section>
        {todo.length > 0 && (
          <section className="card flex flex-col gap-3 border-gold p-5" aria-label="Finish setting up">
            <div>
              <h2 className="text-lg font-semibold">Finish setting up · {todo.length} left</h2>
              <p className="text-sm text-body">Do these once and the front desk, doctors and bills all work smoothly.</p>
            </div>
            <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {todo.map((t) => (
                <li key={t.key}><a href={t.href} className="flex h-full flex-col rounded-xl border border-line bg-white p-3 no-underline hover:border-ink">
                  <strong className="text-sm text-ink">{t.label} →</strong><span className="text-xs text-body">{t.hint}</span>
                </a></li>
              ))}
            </ul>
          </section>
        )}
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {kpis.map((k) => (
            <div key={k.label} className="card flex flex-col gap-1 p-4">
              <span className="text-sm text-body">{k.label}</span>
              <strong className="font-serif text-3xl font-medium tabular-nums">{k.value}</strong>
              <span className={`text-xs font-semibold ${k.tone}`}>{k.sub}</span>
            </div>
          ))}
        </div>
        <div className="flex flex-col gap-5 xl:flex-row xl:items-start">
          <div className="flex min-w-0 flex-1 flex-col gap-5">
            <section className="card overflow-x-auto p-5">
              <h2 className="mb-2 text-lg font-semibold">By doctor</h2>
              <table className="w-full min-w-[520px] text-left text-sm">
                <thead className="text-xs text-muted"><tr><th className="py-2">Doctor</th><th className="py-2 text-right">Seen</th><th className="py-2 text-right">No-show</th><th className="py-2 text-right">Billed</th><th className="py-2 text-right">Notes signed</th></tr></thead>
                <tbody>
                  {s.byDoctor.map((d) => (
                    <tr key={d.name} className="border-t border-line-soft tabular-nums">
                      <td className="py-2 font-semibold">{d.name}</td><td className="py-2 text-right">{d.seen}</td><td className="py-2 text-right">{d.noShow}</td>
                      <td className="py-2 text-right">{formatRupees(d.billedPaise)}</td>
                      <td className={`py-2 text-right font-semibold ${d.signed < d.seen ? "text-gold-text" : "text-[#24563A]"}`}>{d.signed} of {d.seen}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
            <section className="card p-5">
              <h2 className="mb-3 text-lg font-semibold">Where patients came from</h2>
              <div className="flex flex-col gap-2">
                {s.sources.map((x) => (
                  <div key={x.key} className="grid grid-cols-[140px_1fr_32px] items-center gap-3 text-sm">
                    <span>{x.label}</span>
                    <div className="h-3 overflow-hidden rounded-md bg-line-soft"><div className="h-3 rounded-md bg-navy" style={{ width: `${(x.n / maxSource) * 100}%` }} /></div>
                    <span className="text-right tabular-nums">{x.n}</span>
                  </div>
                ))}
              </div>
            </section>
          </div>
          <div className="flex w-full flex-col gap-5 xl:w-96">
            <section className="card flex flex-col gap-3 p-5">
              <h2 className="text-lg font-semibold">Plan use</h2>
              {[
                ["Chairs", s.usage.chairs.used, s.usage.chairs.limit],
                ...(s.usage.aiNotes.limit ? [["AI notes this month", s.usage.aiNotes.used, s.usage.aiNotes.limit]] : []),
              ].map(([label, used, limit]) => (
                <div key={String(label)} className="flex flex-col gap-1.5 text-sm">
                  <div className="flex justify-between"><span>{label}</span><span className="tabular-nums text-body">{String(used)}{limit ? ` of ${limit}` : ""}</span></div>
                  {limit ? <div className="h-2 overflow-hidden rounded bg-line-soft"><div className="h-2 bg-gold-light" style={{ width: `${Math.min(100, (Number(used) / Number(limit)) * 100)}%` }} /></div> : null}
                </div>
              ))}
              <div className="flex justify-between text-sm"><span>People with a login</span><span className="text-body">{s.usage.people}</span></div>
              <a href="/studio/settings" className="text-sm">Team and settings →</a>
            </section>
            <section className="card flex flex-col gap-2 p-5">
              <h2 className="text-lg font-semibold">Recent activity</h2>
              <ul className="flex flex-col text-sm">
                {s.activity.map((a, i) => (
                  <li key={i} className="flex flex-col border-t border-line-soft py-1.5">
                    <span>{a.what}</span>
                    <span className="text-xs text-muted">{a.who} · {new Date(a.at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</span>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>
      </div>
    </Shell>
  );
}

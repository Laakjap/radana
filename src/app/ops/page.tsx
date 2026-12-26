import Link from "next/link";
import OpsShell from "@/components/ops/Shell";
import Bars from "@/components/ops/Bars";
import { requireOps } from "@/lib/auth/ops";
import { businessSummary, HEALTH_LABEL, type ClinicUsage } from "@/lib/ops/metrics";
import { inr } from "@/lib/plans";
import { cleanupHealth } from "@/lib/retention";

export const dynamic = "force-dynamic";

const TONE = { red: "bg-danger", gold: "bg-gold", blue: "bg-navy" } as const;
const HEALTH_PILL: Record<ClinicUsage["health"], string> = {
  active: "bg-teal-tint text-teal-deep", quiet: "bg-gold-tint text-gold-text", setting_up: "bg-navy-tint text-navy-deep",
  website_only: "bg-line-soft text-[#475569]", inactive: "bg-line-soft text-[#475569]",
};
const BILL_PILL: Record<string, string> = {
  paid: "bg-teal-tint text-teal-deep", due_soon: "bg-navy-tint text-navy-deep", overdue: "bg-danger-tint text-danger-text",
  not_started: "bg-gold-tint text-gold-text", no_charge: "bg-line-soft text-[#475569]",
};
const ago = (iso: string | null, now: Date) => {
  if (!iso) return "never";
  const d = Math.floor((now.getTime() - new Date(iso).getTime()) / 86_400_000);
  return d <= 0 ? "today" : d === 1 ? "yesterday" : `${d} days ago`;
};

function Tile({ label, value, sub, href }: { label: string; value: string; sub?: string; href?: string }) {
  const inner = (
    <>
      <p className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</p>
      <p className="mt-1.5 font-serif text-[28px] leading-none text-ink">{value}</p>
      {sub && <p className="mt-1.5 text-xs text-muted">{sub}</p>}
    </>
  );
  return href ? <Link href={href} className="card block p-4 no-underline hover:border-navy">{inner}</Link> : <div className="card p-4">{inner}</div>;
}

export default async function CommandCentre() {
  await requireOps();
  const now = new Date();
  const [x, health] = await Promise.all([businessSummary(now), cleanupHealth()]);
  const paying = x.byPlan.filter((p) => p.clinics > 0);
  const real = x.usage.filter((u) => !u.demo);

  return (
    <OpsShell active="/ops">
      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-serif text-3xl">Command centre</h1>
            <p className="text-sm text-muted">Radana today: money, clinics, and what needs you. {now.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })}</p>
          </div>
          <form action="/ops/assistant" className="flex w-full max-w-md gap-2">
            <label htmlFor="ask" className="sr-only">Ask Radana AI</label>
            <input id="ask" name="q" className="field flex-1" placeholder="Ask or tell Radana AI… e.g. who is overdue?" />
            <button className="btn-primary">Ask</button>
          </form>
        </div>
        {health.warning && <p role="alert" className="rounded-xl bg-danger-tint p-3 text-sm text-danger-text">{health.warning} <Link href="/ops/settings">Details</Link></p>}

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
          <Tile label="MRR" value={inr(x.mrrInr)} sub={`ARR ${inr(x.arrInr)} · before GST`} href="/ops/billing" />
          <Tile label="Paying clinics" value={String(x.clinics.approved)} sub={paying.map((p) => `${p.clinics} ${p.label}`).join(" · ") || "none yet"} href="/ops/clinics?status=approved" />
          <Tile label="Collected" value={inr(x.collectedThisMonthInr)} sub={`this month · ${inr(x.collected30dInr)} in 30 days`} href="/ops/billing" />
          <Tile label="Overdue" value={inr(x.overdueInr)} sub="per month, unpaid" href="/ops/billing" />
          <Tile label="Websites live" value={String(x.clinics.live)} sub={`${x.clinics.inReview} in review · ${x.clinics.onboarding} onboarding`} href="/ops/websites" />
          <Tile label="Leads to call" value={String(x.leadsOpen)} sub="from the chat and demo form" href="/ops/leads" />
        </div>

        <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
          <section className="card p-5">
            <div className="flex items-baseline justify-between">
              <h2 className="text-lg font-semibold text-ink">Needs you</h2>
              <span className="text-xs text-muted">{x.attention.length} item(s) · also emailed each morning</span>
            </div>
            {x.attention.length === 0 ? (
              <p className="mt-3 text-sm text-muted">All clear. Nothing needs you right now.</p>
            ) : (
              <ul className="mt-3 divide-y divide-line-soft">
                {x.attention.slice(0, 14).map((a, i) => (
                  <li key={i} className="flex items-center gap-3 py-2.5 text-sm">
                    <span className={`h-2 w-2 shrink-0 rounded-full ${TONE[a.tone]}`} aria-hidden />
                    <Link href={a.href} className="flex-1 text-body no-underline hover:text-navy">{a.text}</Link>
                    <Link href={`/ops/assistant?q=${encodeURIComponent(`Help me with this: ${a.text}`)}`} className="text-xs font-semibold text-navy no-underline">Ask AI</Link>
                  </li>
                ))}
              </ul>
            )}
            {x.attention.length > 14 && <p className="mt-2 text-xs text-muted">and {x.attention.length - 14} more.</p>}
          </section>

          <section className="grid grid-cols-2 gap-3">
            <Bars title="New clinics" values={x.series.newClinics} labels={x.series.labels} />
            <Bars title="Leads" values={x.series.leads} labels={x.series.labels} color="#0E9384" />
            <Bars title="Website booking requests" values={x.series.websiteRequests} labels={x.series.labels} color="#0E9384" />
            <Bars title="Collected from clinics" values={x.series.collectedInr} labels={x.series.labels} money />
          </section>
        </div>

        <section className="card overflow-x-auto">
          <div className="flex items-baseline justify-between p-5 pb-2">
            <h2 className="text-lg font-semibold text-ink">How each clinic is using Radana</h2>
            <Link href="/ops/clinics" className="text-sm font-semibold no-underline">All clinics →</Link>
          </div>
          <table className="w-full min-w-[980px] text-sm">
            <thead>
              <tr className="border-b border-line-soft text-left text-xs font-bold text-muted">
                <th className="px-5 py-3">CLINIC</th><th className="p-3">PLAN</th><th className="p-3">HEALTH</th><th className="p-3 text-right">APPTS 7D</th>
                <th className="p-3 text-right">BILLED 30D</th><th className="p-3 text-right">WEB REQUESTS 30D</th><th className="p-3 text-right">AI NOTES</th>
                <th className="p-3">LAST ACTIVE</th><th className="p-3">SUBSCRIPTION</th>
              </tr>
            </thead>
            <tbody>
              {x.usage.length === 0 && <tr><td colSpan={9} className="p-6 text-muted">No clinics yet.</td></tr>}
              {x.usage.map((u) => (
                <tr key={u.id} className={`border-b border-paper last:border-0 hover:bg-paper-soft ${u.demo ? "opacity-60" : ""}`}>
                  <td className="px-5 py-3"><Link href={`/ops/clinics/${u.id}`} className="font-semibold text-ink">{u.name}</Link>{u.demo && <span className="ml-1.5 pill bg-line-soft text-[#475569]">DEMO</span>}<div className="text-xs text-muted">{u.logins} login(s) · website {u.website}</div></td>
                  <td className="p-3">{u.planLabel}</td>
                  <td className="p-3"><span className={`pill ${HEALTH_PILL[u.health]}`}>{HEALTH_LABEL[u.health]}</span></td>
                  <td className="p-3 text-right tabular-nums">{u.plan === "website" ? "—" : u.appointments7d}</td>
                  <td className="p-3 text-right tabular-nums">{u.plan === "website" ? "—" : `${inr(u.billed30dInr)} (${u.bills30d})`}</td>
                  <td className="p-3 text-right tabular-nums">{u.websiteRequests30d}</td>
                  <td className="p-3 text-right tabular-nums">{u.aiNotesIncluded ? `${u.aiNotesThisMonth}/${u.aiNotesIncluded}` : "—"}</td>
                  <td className="p-3 text-muted">{ago(u.lastActivityAt, now)}</td>
                  <td className="p-3">{u.demo ? "—" : <span className={`pill ${BILL_PILL[u.billing.state]}`}>{u.billing.label}{u.billing.paidUntil && u.billing.state !== "no_charge" ? ` · ${new Date(`${u.billing.paidUntil}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}` : ""}</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {real.length > 0 && <p className="px-5 pb-4 pt-2 text-xs text-muted">Usage is counts only. Ops never sees patient details here.</p>}
        </section>
      </div>
    </OpsShell>
  );
}

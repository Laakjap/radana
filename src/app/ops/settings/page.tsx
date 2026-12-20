import { store } from "@/lib/store";
import SystemCheck from "@/components/ops/SystemCheck";
import OpsShell from "@/components/ops/Shell";
import { requireOps } from "@/lib/auth/ops";
import { cleanupHealth } from "@/lib/retention";
import { uploadsOn } from "@/lib/media";
import { addReserved, removeReserved, toggleFeature } from "../actions";
import { FEATURES, getFeatures, type FeatureKey } from "@/lib/features";
import { recentErrors } from "@/lib/alerts";

export const dynamic = "force-dynamic";

export default async function Settings({ searchParams }: { searchParams: { error?: string } }) {
  await requireOps();
  const [words, health] = await Promise.all([store.listReservedWords(), cleanupHealth()]);
  const [features, errors] = await Promise.all([getFeatures(), recentErrors()]);
  return (
    <OpsShell active="/ops/settings">
      <div className="flex max-w-3xl flex-col gap-6">
        <h1 className="font-serif text-3xl">Settings</h1>
        {searchParams.error && <p role="alert" className="rounded-xl bg-danger-tint p-3 text-sm text-danger-text">{searchParams.error}</p>}
        <SystemCheck />
        <section className="card flex flex-col gap-3 p-6" id="features">
          <h2 className="font-serif text-xl">New features: on or off</h2>
          <p className="text-sm text-body">If something new misbehaves, switch it off here. The change applies at once, with no redeploy, and is logged in Activity. Data already saved is kept.</p>
          <ul className="flex flex-col divide-y divide-paper text-sm">
            {(Object.keys(FEATURES) as FeatureKey[]).map((k) => (
              <li key={k} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div><p className="font-semibold text-ink">{FEATURES[k].label}</p><p className="text-xs text-muted">Off: {FEATURES[k].off}</p></div>
                <form action={toggleFeature} className="flex items-center gap-2">
                  <input type="hidden" name="key" value={k} />
                  <input type="hidden" name="on" value={features[k] ? "0" : "1"} />
                  <span className={`pill ${features[k] ? "bg-[#E4F1EC] text-[#24614F]" : "bg-danger-tint text-danger-text"}`}>{features[k] ? "On" : "Off"}</span>
                  <button className="btn-ghost px-3 py-1.5 text-xs">{features[k] ? "Turn off" : "Turn on"}</button>
                </form>
              </li>
            ))}
          </ul>
          <div className="border-t border-line-soft pt-3" id="errors">
            <p className="font-semibold text-ink">Recent errors ({errors.length})</p>
            {errors.length === 0 ? <p className="text-sm text-muted">None recorded.</p> : (
              <ul className="mt-1 max-h-64 overflow-y-auto text-xs text-body">
                {errors.slice(0, 30).map((x, i) => <li key={i} className="border-b border-paper py-1.5"><span className="text-muted">{new Date(x.at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "short", timeStyle: "short" })}</span> · {x.where} · {x.message}</li>)}
              </ul>
            )}
            <p className="mt-1 text-xs text-muted">You get an email at most every 30 minutes while errors happen (needs the email settings).</p>
          </div>
          <p className="text-xs text-muted">Whole-site rollback: in Vercel → Deployments, pick an earlier deployment → Instant Rollback. The code as it was before these features is kept on the branch claude/backup-2026-12-20.</p>
        </section>
        <section className="card flex flex-col gap-3 p-6">
          <h2 className="font-serif text-xl">Switched on</h2>
          <p className="text-sm text-body">What this deployment can use. Anything off needs a setting in Vercel (see docs/VERCEL-ENV.md), then a redeploy.</p>
          <ul className="flex flex-col divide-y divide-paper text-sm">
            {[
              ["Database (Supabase)", !!process.env.DATABASE_URL],
              ["Photo uploads (Vercel Blob)", uploadsOn()],
              ["Write with AI (Anthropic)", !!process.env.ANTHROPIC_API_KEY?.trim()],
              ["Emails (ZeptoMail)", !!process.env.SMTP_HOST?.trim() && !!process.env.SMTP_PASS?.trim()],
              ["Clinic custom domains (Vercel API)", !!process.env.VERCEL_API_TOKEN?.trim()],
            ].map(([label, on]) => (
              <li key={label as string} className="flex items-center justify-between py-2">
                <span>{label}</span>
                <span className={`pill ${on ? "bg-[#E4F1EC] text-[#24614F]" : "bg-danger-tint text-danger-text"}`}>{on ? "On" : "Off"}</span>
              </li>
            ))}
          </ul>
        </section>
        <section className="card flex flex-col gap-2 p-6">
          <h2 className="font-serif text-xl">Daily clean-up</h2>
          <p className="text-sm text-body">Booking requests are erased 12 months after they arrive, by a job Vercel runs every morning at 07:30 IST, which also emails you the Ops digest.</p>
          <p className="text-sm">
            {health.state
              ? `Last ran ${new Date(health.state.lastRunAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}, erased ${health.state.erased}.`
              : "Has not run yet."}
          </p>
          {health.warning && <p role="alert" className="rounded-xl bg-danger-tint p-3 text-sm text-danger-text">{health.warning} Check the Cron Jobs page of the Vercel project.</p>}
        </section>
        <section className="card flex flex-col gap-3 p-6">
          <h2 className="font-serif text-xl">Reserved subdomains</h2>
          <p className="text-sm text-body">These names are never given to a clinic.</p>
          <ul className="flex flex-wrap gap-2">
            {words.map((w) => (
              <li key={w}>
                <form action={removeReserved} className="flex items-center gap-1 rounded-full border border-line bg-white px-3 py-1 text-sm">
                  <input type="hidden" name="word" value={w} />
                  {w}
                  <button aria-label={`Remove ${w}`} className="ml-1 text-muted">×</button>
                </form>
              </li>
            ))}
          </ul>
          <form action={addReserved} className="flex items-end gap-2">
            <div><label className="label" htmlFor="w">Add a word</label><input id="w" name="word" className="field" /></div>
            <button className="btn-ghost">Add</button>
          </form>
        </section>
      </div>
    </OpsShell>
  );
}

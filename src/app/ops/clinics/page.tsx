import Link from "next/link";
import { isPlan, planLabel, PLANS, SOLD_PLANS } from "@/lib/plans";
import { store } from "@/lib/store";
import OpsShell, { STATUS_PILL, STATUS_LABEL } from "@/components/ops/Shell";
import { createClinic } from "../actions";
import { publicName } from "@/lib/tenants";
import { ROOT_DOMAIN } from "@/lib/site-defaults";
import { isLive } from "@/lib/resolve";
import { requireOps } from "@/lib/auth/ops";
import { growthWithoutCheck } from "@/lib/admin";
import { cleanupHealth } from "@/lib/retention";
import type { CarePlan, Plan, TenantStatus } from "@/lib/types";

export const dynamic = "force-dynamic";

const FILTERS = [["all", "All"], ["draft", "Onboarding"], ["pending_review", "In review"], ["changes_requested", "Changes requested"], ["approved", "Approved"], ["rejected", "Rejected"], ["suspended", "Suspended"]] as const;
type SP = { status?: string; plan?: string; care?: string; q?: string; error?: string };

export default async function OpsClinics({ searchParams }: { searchParams: SP }) {
  await requireOps();
  const status = (FILTERS.some(([k]) => k === searchParams.status) ? searchParams.status : "all") as "all" | TenantStatus;
  const plan = isPlan(searchParams.plan) ? (searchParams.plan as Plan) : undefined;
  const care = ["none", "basic", "growth"].includes(searchParams.care || "") ? (searchParams.care as CarePlan) : undefined;
  const q = (searchParams.q || "").trim().slice(0, 60);
  const [all, list, missingCare, health] = await Promise.all([
    store.listTenants(),
    store.listTenants({ status: status === "all" ? undefined : status, plan, carePlan: care, search: q || undefined }),
    growthWithoutCheck(),
    cleanupHealth(),
  ]);
  const count = (s: string) => (s === "all" ? all.length : all.filter((t) => t.status === s).length);
  const href = (patch: Partial<SP>) => {
    const p = new URLSearchParams(Object.entries({ status, plan, care, q, ...patch }).filter(([, v]) => v && v !== "all") as [string, string][]);
    return `/ops/clinics${p.size ? `?${p}` : ""}`;
  };

  return (
    <OpsShell active="/ops/clinics">
      <div className="flex flex-col gap-6">
        <div>
          <h1 className="font-serif text-3xl">Clinics</h1>
          <p className="text-sm text-muted">Every clinic, its plan, website and status. Nothing goes live without your approval.</p>
        </div>
        {searchParams.error && <p role="alert" className="rounded-xl bg-danger-tint p-3 text-sm text-danger-text">{searchParams.error}</p>}
        {health.warning && <p role="alert" className="rounded-xl bg-danger-tint p-3 text-sm text-danger-text">{health.warning} <Link href="/ops/settings">Details</Link></p>}
        {missingCare.length > 0 && (
          <p className="rounded-xl bg-gold-tint p-3 text-sm text-gold-text">
            {missingCare.length} Growth clinic(s) have no care checklist this month: {missingCare.map((t, i) => <span key={t.id}>{i ? ", " : ""}<Link href={`/ops/clinics/${t.id}?tab=care`}>{publicName(t)}</Link></span>)}
          </p>
        )}

        <details className="card p-5">
          <summary className="cursor-pointer font-semibold">+ Add a clinic yourself</summary>
          <p className="mt-1 text-sm text-muted">For a doctor you signed in person. It starts &quot;in review&quot;; approving it creates the owner login and setup link.</p>
          <form action={createClinic} className="mt-4 grid gap-3 sm:grid-cols-3">
            <div><label className="label" htmlFor="bn">Clinic name</label><input id="bn" name="brandName" required className="field" /></div>
            <div><label className="label" htmlFor="rn">Registered name</label><input id="rn" name="registeredName" className="field" placeholder="Same if blank" /></div>
            <div><label className="label" htmlFor="ar">Area, city</label><input id="ar" name="location" className="field" /></div>
            <div><label className="label" htmlFor="ph">Phone</label><input id="ph" name="contactNumber" className="field" /></div>
            <div><label className="label" htmlFor="em">Email (owner login)</label><input id="em" name="email" type="email" className="field" /></div>
            <div><label className="label" htmlFor="ml">Google Maps link</label><input id="ml" name="mapsLink" className="field" /></div>
            <div><label className="label" htmlFor="pl">Plan</label><select id="pl" name="plan" defaultValue="clinic" className="field">{SOLD_PLANS.map((p) => <option key={p} value={p}>{planLabel(p)}</option>)}</select></div>
            <div><label className="label" htmlFor="cp">Care plan</label><select id="cp" name="carePlan" className="field"><option value="none">None</option><option value="basic">Basic</option><option value="growth">Growth</option></select></div>
            <button className="btn-primary self-end">Create clinic</button>
          </form>
        </details>

        <div className="flex flex-wrap gap-2">
          {FILTERS.map(([k, l]) => (
            <Link key={k} href={href({ status: k })} className={`rounded-full border px-3.5 py-1.5 text-sm no-underline ${status === k ? "border-ink bg-ink text-white" : "border-line bg-white text-body"}`}>
              {l} ({count(k)})
            </Link>
          ))}
        </div>
        <form className="flex flex-wrap items-end gap-3" action="/ops/clinics">
          {status !== "all" && <input type="hidden" name="status" value={status} />}
          <div><label className="label" htmlFor="q">Search name</label><input id="q" name="q" defaultValue={q} className="field" placeholder="Start of a word" /></div>
          <div><label className="label" htmlFor="fp">Plan</label><select id="fp" name="plan" defaultValue={plan ?? ""} className="field"><option value="">Any</option>{(Object.keys(PLANS) as Plan[]).map((p) => <option key={p} value={p}>{planLabel(p)}</option>)}</select></div>
          <div><label className="label" htmlFor="fc">Care plan</label><select id="fc" name="care" defaultValue={care ?? ""} className="field"><option value="">Any</option><option value="none">None</option><option value="basic">Basic</option><option value="growth">Growth</option></select></div>
          <button className="btn-ghost">Filter</button>
        </form>

        <div className="card overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead>
              <tr className="border-b border-line-soft text-left text-xs font-bold text-muted">
                <th className="p-4">CLINIC</th><th className="p-4">STATUS</th><th className="p-4">PLAN</th><th className="p-4">WEBSITE</th><th className="p-4">ADDRESS</th><th className="p-4">UPDATED</th>
              </tr>
            </thead>
            <tbody>
              {list.length === 0 && <tr><td colSpan={6} className="p-6 text-muted">No clinics match.</td></tr>}
              {list.map((t) => (
                <tr key={t.id} className="border-b border-paper last:border-0 hover:bg-paper-soft">
                  <td className="p-4"><Link href={`/ops/clinics/${t.id}`} className="font-semibold text-[#0F2A5C]">{publicName(t)}</Link><div className="text-xs text-muted">{[t.area, t.city].filter(Boolean).join(", ") || t.location || "—"}</div></td>
                  <td className="p-4"><span className={`pill ${STATUS_PILL[t.status]}`}>{STATUS_LABEL[t.status]}</span></td>
                  <td className="p-4">{planLabel(t.plan)}{t.carePlan !== "none" && <span className="ml-1.5 pill bg-gold-tint text-gold-text">{t.carePlan}</span>}</td>
                  <td className="p-4">{isLive(t) ? "Live" : t.site.offline && t.site.published ? "Offline" : t.modules.website ? "Not published" : "Off"}{t.site.pendingReview && <span className="ml-1.5 pill bg-gold-tint text-gold-text">CHANGES TO REVIEW</span>}</td>
                  <td className="p-4 text-[13px]">{t.domain.customDomain || (t.domain.subdomain ? `${t.domain.subdomain}.${ROOT_DOMAIN}` : "—")}</td>
                  <td className="p-4 text-muted">{new Date(t.updatedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </OpsShell>
  );
}

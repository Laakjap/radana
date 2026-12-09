import Link from "next/link";
import { store } from "@/lib/store";
import OpsShell, { STATUS_PILL, STATUS_LABEL } from "@/components/ops/Shell";
import { createClinic } from "./actions";
import { publicName } from "@/lib/tenants";
import { ROOT_DOMAIN } from "@/lib/site-defaults";

export const dynamic = "force-dynamic";

const FILTERS = [["all", "All"], ["pending_review", "In review"], ["approved", "Approved"], ["changes_requested", "Changes requested"], ["draft", "Onboarding"]] as const;

export default async function OpsHome({ searchParams }: { searchParams: { status?: string; error?: string } }) {
  const all = await store.listTenants();
  const status = searchParams.status || "all";
  const list = status === "all" ? all : all.filter((t) => t.status === status);
  const count = (s: string) => (s === "all" ? all.length : all.filter((t) => t.status === s).length);

  return (
    <OpsShell active="/ops">
      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-serif text-3xl">Clinics</h1>
            <p className="text-sm text-muted">Every clinic, its plan, website and status. Nothing goes live without your approval.</p>
          </div>
        </div>
        {searchParams.error && <p className="rounded-xl bg-danger-tint p-3 text-sm text-danger-text">{searchParams.error}</p>}

        <details className="card p-5">
          <summary className="cursor-pointer font-semibold">+ Add a clinic yourself</summary>
          <p className="mt-1 text-sm text-muted">For a doctor you signed in person. Skips public onboarding; you approve and send the Studio link.</p>
          <form action={createClinic} className="mt-4 grid gap-3 sm:grid-cols-3">
            <div><label className="label" htmlFor="bn">Clinic name</label><input id="bn" name="brandName" required className="field" /></div>
            <div><label className="label" htmlFor="rn">Registered name</label><input id="rn" name="registeredName" className="field" placeholder="Same if blank" /></div>
            <div><label className="label" htmlFor="ar">Area, city</label><input id="ar" name="location" className="field" /></div>
            <div><label className="label" htmlFor="ph">Phone</label><input id="ph" name="contactNumber" className="field" /></div>
            <div><label className="label" htmlFor="em">Email</label><input id="em" name="email" type="email" className="field" /></div>
            <div><label className="label" htmlFor="pl">Plan</label><select id="pl" name="plan" className="field"><option value="core">Core</option><option value="ai">AI</option></select></div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="carePlan" /> Website care plan</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="tool" /> Clinic tool</label>
            <button className="btn-primary sm:col-start-3">Create clinic</button>
          </form>
        </details>

        <div className="flex flex-wrap gap-2">
          {FILTERS.map(([k, l]) => (
            <Link key={k} href={k === "all" ? "/ops" : `/ops?status=${k}`} className={`rounded-full border px-3.5 py-1.5 text-sm no-underline ${status === k ? "border-ink bg-ink text-white" : "border-line bg-white text-body"}`}>
              {l} ({count(k)})
            </Link>
          ))}
        </div>

        <div className="card overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead>
              <tr className="border-b border-line-soft text-left text-xs font-bold text-muted">
                <th className="p-4">CLINIC</th><th className="p-4">STATUS</th><th className="p-4">PLAN</th><th className="p-4">WEBSITE</th><th className="p-4">ADDRESS</th><th className="p-4">UPDATED</th>
              </tr>
            </thead>
            <tbody>
              {list.length === 0 && <tr><td colSpan={6} className="p-6 text-muted">No clinics here yet.</td></tr>}
              {list.map((t) => (
                <tr key={t.id} className="border-b border-paper last:border-0 hover:bg-paper-soft">
                  <td className="p-4"><Link href={`/ops/clinics/${t.id}`} className="font-semibold text-[#181B1F]">{publicName(t)}</Link><div className="text-xs text-muted">{t.location || "—"}</div></td>
                  <td className="p-4"><span className={`pill ${STATUS_PILL[t.status]}`}>{STATUS_LABEL[t.status]}</span></td>
                  <td className="p-4 uppercase">{t.plan}{t.carePlan && <span className="ml-1.5 pill bg-gold-tint text-gold-text">CARE</span>}</td>
                  <td className="p-4">{t.site.published ? "Live" : t.modules.website ? "Not published" : "Off"}{t.site.pendingReview && <span className="ml-1.5 pill bg-gold-tint text-gold-text">CHANGES TO REVIEW</span>}</td>
                  <td className="p-4 font-serif text-[13px]">{t.domain.customDomain || (t.domain.subdomain ? `${t.domain.subdomain}.${ROOT_DOMAIN}` : "—")}</td>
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

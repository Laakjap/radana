import Link from "next/link";
import { store } from "@/lib/store";
import OpsShell from "@/components/ops/Shell";
import { siteChecks } from "@/lib/checks";
import { publicName } from "@/lib/tenants";
import { ROOT_DOMAIN } from "@/lib/site-defaults";
import { isLive } from "@/lib/resolve";
import { requireOps } from "@/lib/auth/ops";

export const dynamic = "force-dynamic";

export default async function Websites() {
  await requireOps();
  const sites = (await store.listTenants()).filter((t) => t.modules.website && t.status !== "draft" && t.status !== "rejected");
  return (
    <OpsShell active="/ops/websites">
      <div className="flex flex-col gap-6">
        <div>
          <h1 className="font-serif text-3xl">Websites</h1>
          <p className="text-sm text-muted">Every clinic site you host. Open one to edit content, fix SEO and publish.</p>
        </div>
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[820px] text-sm">
            <thead><tr className="border-b border-line-soft text-left text-xs font-bold text-muted"><th className="p-4">CLINIC</th><th className="p-4">TEMPLATE</th><th className="p-4">ADDRESS</th><th className="p-4">CARE PLAN</th><th className="p-4">LIVE</th><th className="p-4">DRAFT CHECKS</th></tr></thead>
            <tbody>
              {sites.length === 0 && <tr><td colSpan={6} className="p-6 text-muted">No websites yet. Approve a clinic to start one.</td></tr>}
              {sites.map((t) => {
                const issues = siteChecks(t.site.draft).filter((c) => !c.ok);
                const blockers = issues.filter((c) => c.severity === "block").length;
                return (
                  <tr key={t.id} className="border-b border-paper hover:bg-paper-soft">
                    <td className="p-4"><Link href={`/ops/clinics/${t.id}?tab=website`} className="font-semibold text-[#181B1F]">{publicName(t)}</Link>{t.site.pendingReview && <span className="ml-2 pill bg-gold-tint text-gold-text">CHANGES TO REVIEW</span>}</td>
                    <td className="p-4 capitalize">{t.site.draft.template}</td>
                    <td className="p-4 font-serif text-[13px]">{t.domain.customDomain ? `${t.domain.customDomain}${t.domain.customVerified ? "" : " (DNS pending)"}` : `${t.domain.subdomain}.${ROOT_DOMAIN}`}</td>
                    <td className="p-4 capitalize">{t.carePlan}</td>
                    <td className="p-4">{isLive(t) ? <span className="pill bg-navy-tint text-navy-deep">LIVE</span> : <span className="pill bg-line-soft text-[#3F454B]">NOT LIVE</span>}</td>
                    <td className="p-4">{issues.length === 0 ? <span className="pill bg-navy-tint text-navy-deep">ALL GOOD</span> : <span className={`pill ${blockers ? "bg-danger-tint text-danger-text" : "bg-gold-tint text-gold-text"}`}>{blockers ? `${blockers} TO FIX` : `${issues.length} WARNING(S)`}</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-muted">Uptime, SSL and Google Search Console reporting come from Vercel and Google once the domains are live; they are not wired in yet.</p>
      </div>
    </OpsShell>
  );
}

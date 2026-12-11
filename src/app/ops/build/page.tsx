import Link from "next/link";
import { store } from "@/lib/store";
import OpsShell from "@/components/ops/Shell";
import { publicName } from "@/lib/tenants";
import { requireOps } from "@/lib/auth/ops";

export const dynamic = "force-dynamic";

export default async function BuildList() {
  await requireOps();
  const [projects, clinics] = await Promise.all([store.clinic.listCustomSites().catch(() => []), store.listTenants({ status: "approved" })]);
  const byId = new Map(clinics.map((t) => [t.id, t]));
  const without = clinics.filter((t) => !projects.some((p) => p.tenantId === t.id));
  return (
    <OpsShell active="/ops/build">
      <div className="flex flex-col gap-6">
        <div>
          <h1 className="font-serif text-3xl">Build with AI</h1>
          <p className="text-sm text-muted">Custom websites: ₹15,000 one-time with 3 rounds of changes; extra rounds ₹2,500. The clinic still needs a monthly plan for hosting and bookings.</p>
        </div>
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead><tr className="border-b border-line-soft text-left text-xs font-bold text-muted"><th className="p-4">CLINIC</th><th className="p-4">STATUS</th><th className="p-4">CHANGES USED</th><th className="p-4">LIVE VERSION</th><th className="p-4">UPDATED</th></tr></thead>
            <tbody>
              {projects.length === 0 && <tr><td colSpan={5} className="p-6 text-muted">No custom websites yet. Start one below.</td></tr>}
              {projects.map((p) => (
                <tr key={p.id} className="border-b border-paper hover:bg-paper-soft">
                  <td className="p-4"><Link href={`/ops/build/${p.tenantId}`} className="font-semibold text-[#181B1F]">{byId.get(p.tenantId) ? publicName(byId.get(p.tenantId)!) : p.tenantId}</Link></td>
                  <td className="p-4 capitalize">{p.status}</td>
                  <td className="p-4">{p.roundsUsed} of {p.roundsIncluded + p.extraRounds}</td>
                  <td className="p-4">{p.publishedVersion ? `v${p.publishedVersion}` : "—"}</td>
                  <td className="p-4 text-muted">{new Date(p.updatedAt).toLocaleDateString("en-IN")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {without.length > 0 && (
          <div className="card flex flex-col gap-2 p-5">
            <h2 className="text-lg font-semibold">Start for a clinic</h2>
            <div className="flex flex-wrap gap-2">{without.map((t) => <Link key={t.id} href={`/ops/build/${t.id}`} className="btn-ghost">{publicName(t)}</Link>)}</div>
          </div>
        )}
      </div>
    </OpsShell>
  );
}

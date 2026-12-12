import Link from "next/link";
import { notFound } from "next/navigation";
import { store } from "@/lib/store";
import OpsShell from "@/components/ops/Shell";
import BuildClient, { StartForm } from "@/components/ops/BuildClient";
import { publicName } from "@/lib/tenants";
import { requireOps } from "@/lib/auth/ops";
import { canonicalBase, isLive } from "@/lib/resolve";

export const dynamic = "force-dynamic";

export default async function BuildOne({ params }: { params: { tenantId: string } }) {
  await requireOps();
  const t = await store.getTenant(params.tenantId);
  if (!t) notFound();
  const p = await store.clinic.getCustomSite(t.id);
  const versions = p ? await store.clinic.listCustomVersions(p.id) : [];
  return (
    <OpsShell active="/ops/build">
      <div className="flex flex-col gap-4">
        <Link href="/ops/build" className="text-sm">← Build with AI</Link>
        <h1 className="font-serif text-3xl">Custom website · {publicName(t)}</h1>
        {!p ? (
          <div className="card max-w-2xl p-5"><StartForm tenantId={t.id} /></div>
        ) : (
          <>
            <details className="card max-w-3xl p-4 text-sm"><summary className="cursor-pointer font-semibold">Brief</summary><p className="mt-2 whitespace-pre-wrap text-body">{p.brief}</p></details>
            <BuildClient
              tenantId={t.id} messages={p.messages} versions={versions.map((v) => v.n)} published={p.publishedVersion} status={p.status}
              roundsUsed={p.roundsUsed} roundsIncluded={p.roundsIncluded} extraRounds={p.extraRounds} liveUrl={isLive(t) && p.publishedVersion ? canonicalBase(t) : null}
            />
          </>
        )}
      </div>
    </OpsShell>
  );
}

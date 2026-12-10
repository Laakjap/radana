import Link from "next/link";
import { store } from "@/lib/store";
import OpsShell from "@/components/ops/Shell";
import { requireOps } from "@/lib/auth/ops";

export const dynamic = "force-dynamic";

// BR-40/BR-66: who did what and when. Entries can't be edited.
export default async function Activity({ searchParams }: { searchParams: { login?: string } }) {
  await requireOps();
  const list = (await store.listAudit(searchParams.login ? { actorLoginId: searchParams.login } : {})).slice(0, 300);
  return (
    <OpsShell active="/ops/activity">
      <div className="flex flex-col gap-6">
        <div>
          <h1 className="font-serif text-3xl">Activity</h1>
          <p className="text-sm text-muted">Latest 300 entries{searchParams.login ? " for one login" : ""}. Patient details are never written here.</p>
        </div>
        <div className="card p-5">
          <ul className="divide-y divide-line-soft text-sm">
            {list.length === 0 && <li className="py-2 text-muted">Nothing yet.</li>}
            {list.map((a) => (
              <li key={a.id} className="flex justify-between gap-4 py-2.5">
                <span>
                  {a.actorLoginId ? <Link href={`/ops/activity?login=${a.actorLoginId}`} className="font-semibold">{a.actorLabel}</Link> : <strong>{a.actorLabel}</strong>}
                  {a.tenantId && <> · <Link href={`/ops/clinics/${a.tenantId}?tab=activity`}>{a.tenantId}</Link></>} · {a.action}
                </span>
                <span className="whitespace-nowrap text-muted">{new Date(a.at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </OpsShell>
  );
}

import Link from "next/link";
import { store } from "@/lib/store";
import OpsShell from "@/components/ops/Shell";
import { requireOps } from "@/lib/auth/ops";
import { monthOf, growthWithoutCheck } from "@/lib/admin";
import { publicName } from "@/lib/tenants";

export const dynamic = "force-dynamic";

// BR-67: open / done / overdue (open and its month has passed).
export default async function Care({ searchParams }: { searchParams: { show?: string } }) {
  await requireOps();
  const now = new Date();
  const thisMonth = monthOf(now);
  const show = ["open", "done", "overdue"].includes(searchParams.show || "") ? searchParams.show! : "overdue";
  const list =
    show === "overdue"
      ? await store.listCareChecks({ status: "open", monthBefore: thisMonth })
      : await store.listCareChecks({ status: show as "open" | "done" });
  const clinics = await store.getTenantsByIds(Array.from(new Set(list.map((c) => c.tenantId))));
  const name = new Map(clinics.map((t) => [t.id, publicName(t)]));
  const missing = await growthWithoutCheck(now);
  return (
    <OpsShell active="/ops/care">
      <div className="flex flex-col gap-6">
        <div>
          <h1 className="font-serif text-3xl">Care checklists</h1>
          <p className="text-sm text-muted">Growth clinics get one checklist a month. Nothing here is automated.</p>
        </div>
        {missing.length > 0 && (
          <p className="rounded-xl bg-gold-tint p-3 text-sm text-gold-text">
            No checklist yet this month:{" "}
            {missing.map((t, i) => (
              <span key={t.id}>{i ? ", " : ""}<Link href={`/ops/clinics/${t.id}?tab=care`}>{publicName(t)}</Link></span>
            ))}
          </p>
        )}
        <div className="flex gap-2">
          {(["overdue", "open", "done"] as const).map((k) => (
            <Link key={k} href={`/ops/care?show=${k}`} className={`rounded-full border px-3.5 py-1.5 text-sm capitalize no-underline ${show === k ? "border-ink bg-ink text-white" : "border-line bg-white text-body"}`}>{k}</Link>
          ))}
        </div>
        <div className="card">
          <ul className="divide-y divide-line-soft text-sm">
            {list.length === 0 && <li className="p-5 text-muted">Nothing here.</li>}
            {list.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-4 p-4">
                <Link href={`/ops/clinics/${c.tenantId}?tab=care`} className="font-semibold">{name.get(c.tenantId) ?? c.tenantId}</Link>
                <span className="text-muted">
                  {new Date(c.month).toLocaleDateString("en-IN", { month: "long", year: "numeric" })} · {c.status === "done" ? "done" : c.month < thisMonth ? "overdue" : "open"}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </OpsShell>
  );
}

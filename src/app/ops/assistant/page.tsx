import OpsShell from "@/components/ops/Shell";
import AssistantChat from "@/components/ops/AssistantChat";
import { requireOps } from "@/lib/auth/ops";
import { listChangeRequests } from "@/lib/ops/assistant";

export const dynamic = "force-dynamic";

export default async function Assistant({ searchParams }: { searchParams: { q?: string } }) {
  await requireOps();
  const requests = await listChangeRequests();
  const on = !!process.env.ANTHROPIC_API_KEY?.trim();
  return (
    <OpsShell active="/ops/assistant">
      <div className="grid gap-6 xl:grid-cols-[1fr_300px]">
        <div className="flex min-w-0 flex-col gap-4">
          <div>
            <h1 className="font-serif text-3xl">Ask Radana AI</h1>
            <p className="text-sm text-muted">Ask about any clinic, money or usage, or tell it what to change. It shows each change as a card; nothing happens until you press Confirm. Every change is in Activity.</p>
          </div>
          {!on && <p role="alert" className="rounded-xl bg-gold-tint p-3 text-sm text-gold-text">Add ANTHROPIC_API_KEY in Vercel (Production, Secret) to switch the assistant on. Everything else in Ops works without it.</p>}
          <AssistantChat initial={(searchParams.q || "").slice(0, 500)} />
        </div>
        <aside className="flex flex-col gap-4">
          <section className="card p-4 text-sm">
            <h2 className="font-semibold text-ink">It can</h2>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-body">
              <li>Answer: MRR, who&apos;s overdue, which clinics are quiet, any clinic&apos;s details</li>
              <li>Change plans, suspend or reinstate, approve clinics</li>
              <li>Edit and publish website text, hours, SEO, design</li>
              <li>Record payments, give free months, special prices</li>
              <li>Add Studio logins (gives you the setup link)</li>
            </ul>
            <h2 className="mt-3 font-semibold text-ink">It can&apos;t</h2>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-body">
              <li>See patient names, phones or notes</li>
              <li>Change Radana&apos;s code or design. It saves those as change requests below</li>
            </ul>
          </section>
          <section className="card p-4 text-sm">
            <h2 className="font-semibold text-ink">Change requests ({requests.filter((r) => !r.done).length})</h2>
            {requests.length === 0 ? <p className="mt-2 text-muted">None yet.</p> : (
              <ul className="mt-2 divide-y divide-line-soft">
                {requests.slice(0, 15).map((r) => (
                  <li key={r.at} className="py-2"><p className="font-medium text-ink">{r.title}</p><p className="text-xs text-muted">{r.detail}</p><p className="text-[11px] text-muted">{new Date(r.at).toLocaleDateString("en-IN")}</p></li>
                ))}
              </ul>
            )}
            <p className="mt-2 text-xs text-muted">Paste these to Claude to get them built.</p>
          </section>
        </aside>
      </div>
    </OpsShell>
  );
}

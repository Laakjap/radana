import { projectByReviewToken } from "@/lib/custom-sites";
import { publicName } from "@/lib/tenants";
import ReviewReply from "./ReviewReply";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false }, title: "Review your new website · Radana" };

// The clinic's private review page: the latest version, and Approve or Ask for changes.
export default async function Review({ params }: { params: { token: string } }) {
  const f = await projectByReviewToken(params.token);
  if (!f) return <main className="mx-auto max-w-md px-6 py-20 text-center text-body">This review link isn&apos;t valid any more. Ask Radana for a new one.</main>;
  const { project: p, latest } = f;
  const left = Math.max(0, p.roundsIncluded + p.extraRounds - p.roundsUsed);
  return (
    <main className="flex min-h-screen flex-col bg-paper">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-ink px-5 py-3 text-sm text-mist">
        <span><strong className="text-paper">{publicName(f.tenant)}</strong> · your new website, version {latest.n} · {left} round{left === 1 ? "" : "s"} of changes left</span>
        <a href={`/custom-review/${params.token}/view`} target="_blank" rel="noopener" className="text-gold-light">Open full screen ↗</a>
      </div>
      <div className="flex flex-1 flex-col gap-4 p-4 lg:flex-row">
        <iframe title="Website preview" src={`/custom-review/${params.token}/view`} className="min-h-[70vh] flex-1 rounded-2xl border border-line bg-white" />
        <div className="w-full lg:w-96"><ReviewReply token={params.token} approved={p.status === "approved" || p.status === "live"} /></div>
      </div>
    </main>
  );
}

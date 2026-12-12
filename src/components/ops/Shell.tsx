import Link from "next/link";

const NAV = [
  ["/ops", "Clinics"],
  ["/ops/websites", "Websites"],
  ["/ops/build", "Build with AI"],
  ["/ops/leads", "Leads"],
  ["/ops/care", "Care checklists"],
  ["/ops/patients", "Find a patient"],
  ["/ops/activity", "Activity"],
  ["/ops/settings", "Settings"],
] as const;

export default function OpsShell({ active, children }: { active: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-wrap bg-paper">
      <aside className="flex w-full flex-col gap-1 bg-[#0C0F14] p-4 text-sm text-mist sm:min-h-screen sm:w-56">
        <div className="flex items-center gap-2 px-2 pb-4 font-serif text-xl text-[#E9EAEA]">radana<span className="pill bg-[#F0C987] font-sans text-[#3B2606]">OPS</span></div>
        {NAV.map(([href, label]) => (
          <Link key={href} href={href} className={`rounded-lg px-3 py-2.5 no-underline ${active === href ? "bg-[#1E2430] font-semibold text-white" : "text-mist hover:text-white"}`}>{label}</Link>
        ))}
        <Link href="/" className="rounded-lg px-3 py-2.5 text-mist no-underline hover:text-white">Radana website ↗</Link>
        <form action="/api/ops/logout" method="post" className="mt-auto pt-6">
          <button className="w-full rounded-lg px-3 py-2.5 text-left text-mist hover:text-white">Sign out</button>
        </form>
      </aside>
      <main className="min-w-0 flex-1 p-6 sm:p-8">{children}</main>
    </div>
  );
}

export const STATUS_PILL: Record<string, string> = {
  draft: "bg-line-soft text-[#3F454B]",
  pending_review: "bg-gold-tint text-gold-text",
  changes_requested: "bg-plum-tint text-plum-text",
  approved: "bg-navy-tint text-navy-deep",
  rejected: "bg-danger-tint text-danger-text",
  suspended: "bg-line text-[#3F454B]",
};
export const STATUS_LABEL: Record<string, string> = {
  draft: "Onboarding",
  pending_review: "In review",
  changes_requested: "Changes requested",
  approved: "Approved",
  rejected: "Rejected",
  suspended: "Suspended",
};

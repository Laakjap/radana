import { Logo } from "@/components/marketing/Brand";
import Link from "next/link";

const NAV = [
  ["/ops", "Command centre"],
  ["/ops/assistant", "Ask Radana AI"],
  ["/ops/clinics", "Clinics"],
  ["/ops/billing", "Billing"],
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
      <aside className="flex w-full flex-col gap-1 bg-[#0B2049] p-4 text-sm text-mist sm:min-h-screen sm:w-56">
        <div className="flex items-center gap-2 px-2 pb-4"><Logo dark size={24} href={null} /><span className="pill bg-gold-light font-sans text-[#3B2606]">OPS</span></div>
        {NAV.map(([href, label]) => (
          <Link key={href} href={href} className={`rounded-lg px-3 py-2.5 no-underline ${active === href ? "bg-[#1A3A73] font-semibold text-white" : "text-mist hover:text-white"}`}>{label}</Link>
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
  draft: "bg-line-soft text-[#475569]",
  pending_review: "bg-gold-tint text-gold-text",
  changes_requested: "bg-plum-tint text-plum-text",
  approved: "bg-navy-tint text-navy-deep",
  rejected: "bg-danger-tint text-danger-text",
  suspended: "bg-line text-[#475569]",
};
export const STATUS_LABEL: Record<string, string> = {
  draft: "Onboarding",
  pending_review: "In review",
  changes_requested: "Changes requested",
  approved: "Approved",
  rejected: "Rejected",
  suspended: "Suspended",
};

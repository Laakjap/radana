// The frame around every Radana Clinic screen: a dark sidebar (a top bar on phones)
// that shows only what the signed-in role may open.
import { Logo } from "@/components/marketing/Brand";
import type { ClinicContext } from "@/lib/auth/clinic-scope";
import { can, ROLE_LABEL } from "@/lib/clinic/access";
import { needsTerms } from "@/lib/terms";
import TermsBanner from "./TermsBanner";
import Guide, { type GuideKey } from "./Guide";
import { isDemoTenant } from "@/lib/demo-guard";

export type NavKey = "owner" | "today" | "doctor" | "patients" | "money" | "website" | "settings";

export default async function Shell({ ctx, active, canSwitch, guide, children }: { ctx: ClinicContext; active: NavKey; canSwitch: boolean; guide?: GuideKey; children: React.ReactNode }) {
  const demo = await isDemoTenant(ctx.tenant.id);
  const r = ctx.membership.role;
  const links: [NavKey, string, string][] = [];
  if (can(r, "settings")) links.push(["owner", "Overview", "/studio/owner"]);
  if (can(r, "desk")) links.push(["today", "Today", "/studio/today"]);
  if (can(r, "clinical")) links.push(["doctor", r === "owner" ? "My patients today" : "My list today", "/studio/doctor"]);
  if (can(r, "patients")) links.push(["patients", "Patients", "/studio/patients"]);
  if (can(r, "desk")) links.push(["money", "Bills and dues", "/studio/money"]);
  if (can(r, "website")) links.push(["website", "Website", "/studio/site"]);
  if (can(r, "settings")) links.push(["settings", "Team and settings", "/studio/settings"]);
  const name = ctx.tenant.site.published?.displayName || ctx.tenant.brandName;
  return (
    <div className="flex min-h-screen flex-col bg-paper md:flex-row">
      <aside className="flex flex-col gap-1 bg-ink px-4 py-4 text-sm text-mist md:sticky md:top-0 md:h-screen md:w-60 md:shrink-0 md:py-6">
        <div className="flex items-center justify-between gap-2 px-2 pb-3 md:flex-col md:items-start">
          <Logo dark size={26} />
          <span className="pill bg-ink-soft text-gold-light">{ROLE_LABEL[r]}</span>
        </div>
        <nav className="flex flex-wrap gap-1 md:flex-col" aria-label="Clinic">
          {links.map(([k, label, href]) => (
            <a key={k} href={href} aria-current={active === k ? "page" : undefined}
              className={`rounded-lg px-3 py-2.5 no-underline ${active === k ? "bg-ink-soft font-semibold text-paper" : "text-mist hover:text-paper"}`}>{label}</a>
          ))}
        </nav>
        <div className="mt-2 flex flex-wrap items-center gap-3 px-3 text-xs text-mist md:mt-auto md:flex-col md:items-start">
          <span className="font-semibold text-paper">{name}</span>
          <span>{ctx.login.name || ctx.login.email}</span>
          {canSwitch && <a href="/studio/choose" className="text-mist">Switch clinic</a>}
          <form action="/api/studio/logout" method="post"><button className="text-mist underline">Sign out</button></form>
        </div>
      </aside>
      <main className="min-w-0 flex-1 px-4 py-5 md:px-8 md:py-7">
        {demo && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-ink px-4 py-3 text-sm text-mist">
            <span><strong className="text-paper">Demo clinic</strong> · you are <strong className="text-gold-light">{ROLE_LABEL[r]}</strong>. Sample data, shared with others trying the demo.</span>
            <span className="flex flex-wrap items-center gap-2">
              <span>Switch to</span>
              {([["owner", "Owner"], ["reception", "Reception"], ["doctor", "Doctor"]] as const).filter(([k]) => k !== r).map(([k, l]) => (
                <a key={k} href={`/demo/enter?role=${k}`} className="rounded-full bg-ink-soft px-3 py-1 font-semibold text-paper no-underline hover:bg-navy">{l}</a>
              ))}
              <a href="/demo" className="text-mist underline">Exit demo</a>
            </span>
          </div>
        )}
        {r === "owner" && needsTerms(ctx.tenant) && <TermsBanner />}
        <div className="flex flex-col"><Guide page={guide ?? active} demo={demo} /></div>
        {children}
      </main>
    </div>
  );
}

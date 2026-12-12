import { clinicAbilityPage } from "@/lib/clinic/page";
import { listStaff } from "@/lib/clinic/staff";
import { listChairs, listPrices, chairLimit, formatRupees } from "@/lib/clinic/settings";
import Shell from "@/components/clinic/Shell";
import SettingsClient from "@/components/clinic/SettingsClient";
import StudioMessage from "@/components/studio/Message";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false }, title: "Team and settings · Radana Clinic" };

export default async function Settings() {
  const { ctx, error, canSwitch } = await clinicAbilityPage("settings");
  if (!ctx) return <StudioMessage title="Not available">{error}</StudioMessage>;
  const [people, chairs, prices] = await Promise.all([listStaff(ctx), listChairs(ctx), listPrices(ctx)]);
  const limit = chairLimit(ctx.tenant);
  return (
    <Shell ctx={ctx} active="settings" canSwitch={canSwitch}>
      <SettingsClient
        people={people.map((p) => ({ loginId: p.loginId, name: p.name, email: p.email, role: p.role, ready: p.ready, lastSignInAt: p.lastSignInAt, you: p.you }))}
        chairs={chairs.map((c) => ({ id: c.id, name: c.name, active: c.active }))}
        chairLimit={Number.isFinite(limit) ? limit : null}
        prices={prices.map((p) => ({ id: p.id, name: p.name, category: p.category, rupees: formatRupees(p.pricePaise), taxPct: p.taxPct, active: p.active }))}
      />
    </Shell>
  );
}

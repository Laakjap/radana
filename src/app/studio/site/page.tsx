import { clinicPage } from "@/lib/auth/page-scope";
import { myBookings, myClinics } from "@/lib/studio";
import StudioClient from "@/components/studio/StudioClient";
import StudioMessage from "@/components/studio/Message";
import { ROOT_DOMAIN } from "@/lib/site-defaults";
import { isLive } from "@/lib/resolve";
import { redirect } from "next/navigation";
import { can, homeFor } from "@/lib/clinic/access";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false }, title: "Radana Studio" };

export default async function StudioSite({ searchParams }: { searchParams: { tab?: string } }) {
  const { ctx, error } = await clinicPage();
  if (!ctx) return <StudioMessage title="Not available">{error} <p className="mt-4"><a href="/studio/choose">Choose another clinic</a></p></StudioMessage>;
  if (!can(ctx.membership.role, "website")) redirect(homeFor(ctx));
  const t = ctx.tenant;
  const [bookings, clinics] = await Promise.all([myBookings(ctx), myClinics(ctx.login.id)]);
  const live = isLive(t);
  return (
    <StudioClient
      initialTab={searchParams.tab === "requests" ? "requests" : "site"}
      clinicName={t.site.draft.displayName || t.brandName}
      canSwitch={clinics.length > 1}
      draft={t.site.draft}
      previewUrl="/studio/preview"
      liveUrl={live ? (t.domain.customDomain && t.domain.customVerified ? `https://${t.domain.customDomain}` : `https://${t.domain.subdomain}.${ROOT_DOMAIN}`) : null}
      address={t.domain.customDomain && t.domain.customVerified ? t.domain.customDomain : `${t.domain.subdomain}.${ROOT_DOMAIN}`}
      pendingReview={t.site.pendingReview}
      lastPublished={t.site.publishedAt}
      carePlan={t.carePlan}
      clinicHref={t.modules.tool ? "/studio/home" : null}
      bookings={bookings.map((b) => ({ id: b.id, at: b.receivedAt, name: b.name, phone: b.phone, need: b.need, when: b.preferredTime, status: b.status }))}
    />
  );
}

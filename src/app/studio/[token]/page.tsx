import { notFound } from "next/navigation";
import { store } from "@/lib/store";
import { MiniHeader } from "@/components/marketing/Brand";
import StudioClient from "./StudioClient";
import { ROOT_DOMAIN } from "@/lib/site-defaults";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false }, title: "Radana Studio" };

export default async function Studio({ params }: { params: { token: string } }) {
  const t = await store.getTenantByStudioToken(params.token);
  if (!t) notFound();
  if (t.status !== "approved") {
    return (
      <main className="min-h-screen bg-paper">
        <MiniHeader />
        <p className="mx-auto max-w-md px-6 py-24 text-center text-body">
          {t.status === "suspended" ? "This clinic's account is paused. Contact hello@radana.in." : "Your clinic is still being reviewed. This link will work once it's approved."}
        </p>
      </main>
    );
  }
  const bookings = (await store.listBookings(t.id)).slice(0, 20);
  return (
    <StudioClient
      token={params.token}
      clinicName={t.site.draft.displayName || t.brandName}
      draft={t.site.draft}
      previewUrl={`/sites/${t.domain.subdomain}?preview=${t.site.previewToken}`}
      liveUrl={t.site.published ? `/sites/${t.domain.subdomain}` : null}
      address={t.domain.customDomain && t.domain.customVerified ? t.domain.customDomain : `${t.domain.subdomain}.${ROOT_DOMAIN}`}
      pendingReview={t.site.pendingReview}
      lastPublished={t.site.versions[0]?.publishedAt ?? null}
      carePlan={t.carePlan}
      bookings={bookings.map((b) => ({ id: b.id, at: b.createdAt, name: b.name, phone: b.phone, need: b.need, when: b.preferredTime, status: b.status }))}
    />
  );
}

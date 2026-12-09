import type { Tenant } from "./types";

// What the onboarding pages are allowed to see about a clinic.
// Never expose studioToken, tempPassword or preview tokens here.
export function onboardingView(t: Tenant) {
  return {
    id: t.id,
    status: t.status,
    plan: t.plan,
    registeredName: t.registeredName,
    brandName: t.brandName,
    contactNumber: t.contactNumber,
    email: t.email,
    logoUrl: t.logoUrl,
    location: t.location,
    mapsLink: t.mapsLink,
    reviewNote: t.status === "changes_requested" ? t.reviewNote : null,
    subdomain: t.domain.subdomain,
    template: t.site.draft.template,
    draft: t.site.draft,
  };
}
export type OnboardingView = ReturnType<typeof onboardingView>;

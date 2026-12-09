import { store } from "./store";
import type { Tenant } from "./types";
import { defaultSite, slugify, token, uid, RESERVED_SLUGS, splitLocation } from "./site-defaults";

export async function audit(tenantId: string | null, actor: string, action: string) {
  await store.addAudit({ id: uid(), tenantId, at: new Date().toISOString(), actor, action });
}

export function newTenant(partial: Partial<Tenant> = {}): Tenant {
  const now = new Date().toISOString();
  return {
    id: uid(),
    status: "draft",
    createdAt: now,
    updatedAt: now,
    registeredName: "",
    brandName: "",
    contactNumber: "",
    email: "",
    logoUrl: "",
    location: "",
    mapsLink: "",
    plan: "core",
    carePlan: false,
    modules: { tool: true, website: true, voice: false },
    submittedAt: null,
    reviewedAt: null,
    reviewNote: null,
    credentialsIssued: false,
    tempPassword: null,
    studioToken: token(),
    domain: { subdomain: "", customDomain: "", customVerified: false },
    site: {
      draft: defaultSite({}),
      published: null,
      versions: [],
      pendingReview: false,
      previewToken: token(),
      lastGeneratedAt: null,
    },
    ...partial,
  };
}

// Pick a free subdomain from the clinic's brand name.
export async function uniqueSlug(base: string, selfId?: string) {
  let s = slugify(base) || "clinic";
  if (RESERVED_SLUGS.has(s)) s = `${s}-clinic`;
  let candidate = s;
  for (let i = 2; i < 50; i++) {
    const taken = await store.getTenantBySlug(candidate);
    if (!taken || taken.id === selfId) return candidate;
    candidate = `${s}-${i}`;
  }
  return `${s}-${Date.now().toString(36)}`;
}

// After onboarding fields change, keep the website draft's basics in step
// (only fills fields the clinic hasn't edited in Studio yet).
export function seedSiteFromOnboarding(t: Tenant) {
  const d = t.site.draft;
  const name = t.brandName || t.registeredName;
  if (name && (d.displayName === "Your Clinic" || !d.displayName)) {
    const fresh = defaultSite({ displayName: name, phone: t.contactNumber, email: t.email, area: t.location, mapsLink: t.mapsLink, logoUrl: t.logoUrl });
    t.site.draft = { ...fresh, services: d.services, faqs: d.faqs, template: d.template, brandColor: d.brandColor };
  } else {
    d.phone ||= t.contactNumber;
    d.whatsapp ||= t.contactNumber;
    d.email ||= t.email;
    if (!d.area && t.location) { const l = splitLocation(t.location); d.area = l.area; d.city = l.city; }
    d.mapsLink ||= t.mapsLink;
    d.logoUrl ||= t.logoUrl;
  }
}

export const publicName = (t: Tenant) => t.site.published?.displayName || t.brandName || t.registeredName || "Untitled clinic";

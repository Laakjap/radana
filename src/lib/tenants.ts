import { store } from "./store";
import type { ActorType, Tenant } from "./types";
import { defaultSite, splitLocation } from "./site-defaults";
import { randomToken, sha256 } from "./auth/crypto";

export interface Actor {
  type: ActorType;
  loginId?: string | null;
  label: string;
}
export const OPS: Actor = { type: "ops", label: "Ops" };
export const SYSTEM: Actor = { type: "system", label: "System" };
export const PUBLIC: Actor = { type: "public", label: "Public" };
export const loginActor = (l: { id: string; email: string }): Actor => ({ type: "login", loginId: l.id, label: l.email });

/** Activity log entry. Never put patient details in `action` (BR-50). */
export async function audit(tenantId: string | null, actor: Actor, action: string) {
  await store.addAudit({ tenantId, actorType: actor.type, actorLoginId: actor.loginId ?? null, actorLabel: actor.label, action });
}

/** A new clinic (not yet saved). Returns the private keys, which are only shown once. */
export function newTenant(partial: Partial<Tenant> = {}) {
  const onboardingKey = randomToken();
  const previewToken = randomToken();
  const now = new Date().toISOString();
  const t: Tenant = {
    id: "",
    status: "draft",
    createdAt: now,
    updatedAt: now,
    registeredName: "",
    brandName: "",
    contactNumber: "",
    email: "",
    logoUrl: "",
    location: "",
    area: "",
    city: "",
    mapsLink: "",
    plan: "website",
    dantyaInterest: false,
    carePlan: "none",
    modules: { tool: false, website: true, voice: false },
    submittedAt: null,
    reviewedAt: null,
    reviewNote: null,
    source: "onboarding",
    onboardingKeyHash: sha256(onboardingKey),
    domain: { subdomain: "", customDomain: "", customVerified: false },
    terms: { version: "", acceptedAt: null, acceptedBy: "" },
    site: {
      draft: defaultSite({}),
      published: null,
      pendingReview: false,
      submittedAt: null,
      offline: false,
      previewTokenHash: sha256(previewToken),
      publishedAt: null,
      version: 0,
      lastGeneratedAt: null,
    },
    ...partial,
  };
  return { tenant: t, onboardingKey, previewToken };
}

/** New private preview link; the old one stops working. */
export function rotatePreview(t: Tenant) {
  const token = randomToken();
  t.site.previewTokenHash = sha256(token);
  return token;
}

// After onboarding fields change, keep the website draft's basics in step
// (only fills fields the clinic hasn't edited in Studio yet).
export function seedSiteFromOnboarding(t: Tenant) {
  const l = splitLocation(t.location);
  t.area = l.area;
  t.city = l.city;
  const d = t.site.draft;
  const name = t.brandName || t.registeredName;
  if (name && (d.displayName === "Your Clinic" || !d.displayName)) {
    const fresh = defaultSite({ displayName: name, phone: t.contactNumber, email: t.email, area: t.location, mapsLink: t.mapsLink, logoUrl: t.logoUrl });
    t.site.draft = { ...fresh, services: d.services, faqs: d.faqs, template: d.template, brandColor: d.brandColor };
  } else {
    d.phone ||= t.contactNumber;
    d.whatsapp ||= t.contactNumber;
    d.email ||= t.email;
    if (!d.area && t.location) { d.area = l.area; d.city = l.city; }
    d.mapsLink ||= t.mapsLink;
    d.logoUrl ||= t.logoUrl;
  }
}

export const publicName = (t: Tenant) => t.site.published?.displayName || t.brandName || t.registeredName || "Untitled clinic";

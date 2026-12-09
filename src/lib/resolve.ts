import { store } from "./store";
import { DEMOS } from "./demo";
import { ROOT_DOMAIN } from "./site-defaults";
import type { SiteContent, Tenant } from "./types";

export interface ResolvedSite {
  tenant: Tenant | null;
  content: SiteContent;
  siteKey: string; // used by the booking form API
  isPreview: boolean;
  isDemo: boolean;
  canonicalBase: string; // https://host
}

export async function findTenantByKey(key: string) {
  const k = decodeURIComponent(key);
  if (k.startsWith("d~")) return store.getTenantByDomain(k.slice(2));
  return store.getTenantBySlug(k);
}

export function canonicalBase(t: Tenant) {
  if (t.domain.customDomain && t.domain.customVerified) return `https://${t.domain.customDomain.replace(/^https?:\/\//, "")}`;
  return `https://${t.domain.subdomain}.${ROOT_DOMAIN}`;
}

// Returns the site to render, or null for a 404.
// Live sites need: approved clinic, website module on, something published.
// ?preview=<token> shows the private draft to whoever holds the link.
export async function resolveSite(key: string, previewToken?: string): Promise<ResolvedSite | null> {
  const k = decodeURIComponent(key);
  if (DEMOS[k]) {
    return { tenant: null, content: DEMOS[k], siteKey: k, isPreview: false, isDemo: true, canonicalBase: `https://${ROOT_DOMAIN}/sites/${k}` };
  }
  const t = await findTenantByKey(k);
  if (!t) return null;
  if (previewToken && previewToken === t.site.previewToken) {
    return { tenant: t, content: t.site.draft, siteKey: k, isPreview: true, isDemo: false, canonicalBase: canonicalBase(t) };
  }
  const live = t.status === "approved" && t.modules.website && t.site.published;
  if (!live) return null;
  return { tenant: t, content: t.site.published!, siteKey: k, isPreview: false, isDemo: false, canonicalBase: canonicalBase(t) };
}

// schema.org Dentist markup so Google understands the clinic.
export function dentistJsonLd(c: SiteContent, url: string) {
  return {
    "@context": "https://schema.org",
    "@type": "Dentist",
    name: c.displayName,
    url,
    telephone: c.phone || undefined,
    email: c.email || undefined,
    image: c.heroImageUrl || c.logoUrl || undefined,
    logo: c.logoUrl || undefined,
    description: c.seo.description,
    address: {
      "@type": "PostalAddress",
      streetAddress: c.address || undefined,
      addressLocality: c.area || undefined,
      addressRegion: c.city === "Bengaluru" ? "Karnataka" : undefined,
      addressCountry: "IN",
    },
    hasMap: c.mapsLink || undefined,
    openingHours: c.hours || undefined,
    employee: c.doctors.map((d) => ({ "@type": "Person", name: d.name, jobTitle: d.qualifications })),
    makesOffer: c.services.map((s) => ({ "@type": "Offer", itemOffered: { "@type": "Service", name: s.title } })),
  };
}

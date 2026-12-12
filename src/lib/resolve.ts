import { unstable_cache } from "next/cache";
import { store } from "./store";
import { siteTag, HOSTS_TAG } from "./cache";
import { sha256 } from "./auth/crypto";
import { DEMOS } from "./demo";
import { ROOT_DOMAIN } from "./site-defaults";
import type { SiteContent, Tenant } from "./types";

export interface ResolvedSite {
  tenant: Tenant | null;
  content: SiteContent;
  siteKey: string;
  isPreview: boolean;
  isDemo: boolean;
  canonicalBase: string;
  customHtml?: string | null; // a live custom design (Build with AI), shown instead of the template
}

export async function findTenantByKey(key: string) {
  const k = decodeURIComponent(key);
  if (k.startsWith("d~")) {
    const t = await store.getTenantByDomain(k.slice(2));
    return t && t.domain.customVerified ? t : null; // BR-17: only verified domains serve the site
  }
  return store.getTenantBySlug(k);
}

export function canonicalBase(t: Tenant) {
  if (t.domain.customDomain && t.domain.customVerified) return `https://${t.domain.customDomain.replace(/^https?:\/\//, "")}`;
  return `https://${t.domain.subdomain}.${ROOT_DOMAIN}`;
}

export const isLive = (t: Tenant) => t.status === "approved" && t.modules.website && !!t.site.published && !t.site.offline;

// Cached published view: page views don't call AALY; publish / offline /
// suspend / domain changes refresh it via revalidateTag (lib/cache.ts).
// "Answered 24/7" is shown only while the clinic's Dantya (voice) module is on.
const withVoiceRule = (c: SiteContent, voice: boolean): SiteContent => (c.showDantyaLine && !voice ? { ...c, showDantyaLine: false } : c);

function cachedLive(k: string) {
  return unstable_cache(
    async () => {
      const t = await findTenantByKey(k);
      if (!t || !isLive(t)) return null;
      const { liveCustomHtml } = await import("./custom-sites");
      return { tenant: t, content: withVoiceRule(t.site.published!, t.modules.voice), canonicalBase: canonicalBase(t), customHtml: await liveCustomHtml(t.id) };
    },
    ["live-site", k],
    { tags: [siteTag(k), HOSTS_TAG], revalidate: 3600 },
  )();
}

// Returns the site to render, or null for the "not available" page.
// Live sites need: approved clinic, website module on, something published, not offline.
// ?preview=<token> shows the private draft to whoever holds the link (never cached).
export async function resolveSite(key: string, previewToken?: string): Promise<ResolvedSite | null> {
  const k = decodeURIComponent(key);
  if (DEMOS[k]) {
    return { tenant: null, content: DEMOS[k], siteKey: k, isPreview: false, isDemo: true, canonicalBase: `https://${ROOT_DOMAIN}/sites/${k}` };
  }
  if (previewToken) {
    const t = await store.getTenantByPreviewHash(sha256(previewToken));
    const owner = await findTenantByKey(k);
    if (t && owner && t.id === owner.id && t.status !== "rejected") {
      return { tenant: t, content: withVoiceRule(t.site.draft, t.modules.voice), siteKey: k, isPreview: true, isDemo: false, canonicalBase: canonicalBase(t) };
    }
    return null;
  }
  const live = await cachedLive(k);
  if (!live) return null;
  return { tenant: live.tenant, content: live.content, siteKey: k, isPreview: false, isDemo: false, canonicalBase: live.canonicalBase, customHtml: live.customHtml ?? null };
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

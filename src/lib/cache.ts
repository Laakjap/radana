// Published clinic sites are served from Vercel's cache (no AALY call per page
// view) and refreshed whenever what's public changes (BR-29).
import { revalidateTag } from "next/cache";
import type { Tenant } from "./types";

export const siteTag = (key: string) => `site:${key}`;
export const HOSTS_TAG = "site-hosts";

export async function refreshSite(t: Pick<Tenant, "id" | "domain">, previous?: { subdomain?: string; customDomain?: string }) {
  const keys = new Set([t.id, t.domain.subdomain, t.domain.customDomain, previous?.subdomain, previous?.customDomain].filter(Boolean) as string[]);
  try {
    for (const k of Array.from(keys)) revalidateTag(siteTag(k));
    revalidateTag(HOSTS_TAG);
  } catch {
    // outside a Next.js request (scripts, tests): nothing is cached
  }
}

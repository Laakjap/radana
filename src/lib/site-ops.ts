// Server-side helpers shared by Studio and Ops: clean incoming website
// content, publish a draft, restore a version, and connect custom domains.
import type { SiteContent, Tenant, TemplateId, BookingMode } from "./types";
import { siteChecks, blocking } from "./checks";
import { uid } from "./site-defaults";
import { store } from "./store";
import { refreshSite } from "./cache";

const str = (v: unknown, max = 300) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const url = (v: unknown) => {
  const s = str(v, 600);
  return /^https:\/\/[^\s"'<>]+$/.test(s) ? s : "";
};
const color = (v: unknown, fallback: string) => (typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v) ? v : fallback);
const arr = <T>(v: unknown, max: number, map: (x: Record<string, unknown>) => T): T[] =>
  Array.isArray(v) ? v.slice(0, max).filter((x) => x && typeof x === "object").map((x) => map(x as Record<string, unknown>)) : [];
const id = (v: unknown) => (typeof v === "string" && /^[\w-]{1,64}$/.test(v) ? v : uid());

// Never trust what the browser sends: rebuild the content field by field.
export function sanitizeSite(input: unknown, prev: SiteContent): SiteContent {
  const i = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const seo = (i.seo && typeof i.seo === "object" ? i.seo : {}) as Record<string, unknown>;
  const template: TemplateId = ["classic", "modern", "warm", "premium", "specialist", "multibranch"].includes(i.template as string) ? (i.template as TemplateId) : prev.template;
  const bookingMode: BookingMode = ["slots", "whatsapp", "call"].includes(i.bookingMode as string) ? (i.bookingMode as BookingMode) : prev.bookingMode;
  return {
    template,
    brandColor: color(i.brandColor, prev.brandColor),
    displayName: str(i.displayName, 80) || prev.displayName,
    tagline: str(i.tagline, 160),
    about: str(i.about, 2000),
    logoUrl: url(i.logoUrl),
    heroImageUrl: url(i.heroImageUrl),
    gallery: (Array.isArray(i.gallery) ? i.gallery : []).slice(0, 24).map(url).filter(Boolean),
    address: str(i.address, 200),
    area: str(i.area, 80),
    city: str(i.city, 60),
    mapsLink: /^https:\/\//.test(str(i.mapsLink, 600)) ? str(i.mapsLink, 600) : "",
    phone: str(i.phone, 20),
    whatsapp: str(i.whatsapp, 20),
    email: str(i.email, 120),
    hours: str(i.hours, 160),
    sundayRule: str(i.sundayRule, 80),
    doctors: arr(i.doctors, 20, (d) => ({
      id: id(d.id),
      name: str(d.name, 80),
      qualifications: str(d.qualifications, 160),
      regNo: str(d.regNo, 40),
      bio: str(d.bio, 800),
      photoUrl: url(d.photoUrl),
      videoUrl: url(d.videoUrl),
      role: d.role === "consultant" ? "consultant" : "specialist",
    })),
    services: arr(i.services, 30, (s) => ({ id: id(s.id), title: str(s.title, 80), short: str(s.short, 240), priceFrom: str(s.priceFrom, 12).replace(/[^\d,]/g, "") })).filter((s) => s.title),
    stories: arr(i.stories, 20, (s) => ({ id: id(s.id), firstName: str(s.firstName, 40), text: str(s.text, 600), consent: s.consent === true })),
    faqs: arr(i.faqs, 30, (f) => ({ id: id(f.id), q: str(f.q, 200), a: str(f.a, 1000) })).filter((f) => f.q),
    bookingMode,
    showDantyaLine: i.showDantyaLine === true,
    aiChat: i.aiChat !== false,
    seo: { title: str(seo.title, 90), description: str(seo.description, 200), keywords: str(seo.keywords, 300) },
    branches: arr(i.branches, 10, (b) => ({
      id: id(b.id), name: str(b.name, 60), address: str(b.address, 200),
      mapsLink: /^https:\/\//.test(str(b.mapsLink, 600)) ? str(b.mapsLink, 600) : "", phone: str(b.phone, 20), hours: str(b.hours, 160),
    })).filter((b) => b.name),
  };
}

export const MAX_VERSIONS = 20; // BR-27

/** Publishes the draft (Ops only). Blocked by the publish rules (BR-19 to BR-24); AALY re-checks on save. */
export async function publishDraft(t: Tenant, by: string): Promise<{ ok: true } | { ok: false; error: string }> {
  if (t.status !== "approved") return { ok: false, error: "Approve the clinic before publishing its website." };
  if (!t.modules.website) return { ok: false, error: "Turn on the website module for this clinic first." };
  if (!t.domain.subdomain) return { ok: false, error: "Set a subdomain first." };
  const blockers = blocking(siteChecks(t.site.draft));
  if (blockers.length) return { ok: false, error: `Fix before publishing: ${blockers.map((b) => b.label).join(", ")}` };
  const content = structuredClone(t.site.draft);
  if (!t.modules.voice) content.showDantyaLine = false;
  const now = new Date().toISOString();
  t.site.published = content;
  t.site.offline = false;
  t.site.pendingReview = false;
  t.site.submittedAt = null;
  t.site.publishedAt = now;
  t.site.version += 1;
  await store.saveTenant(t);
  await store.addVersion({ tenantId: t.id, version: t.site.version, publishedAt: now, publishedBy: by, content });
  await refreshSite(t);
  return { ok: true };
}

/** "Copy into draft": changes the draft only, never the live site (BR-27). */
export async function restoreVersion(t: Tenant, versionId: string) {
  const v = await store.getVersion(versionId);
  if (!v || v.tenantId !== t.id) return false;
  t.site.draft = structuredClone(v.content);
  t.site.pendingReview = false;
  await store.saveTenant(t);
  return true;
}

// Optional: connect custom domains to Vercel automatically.
// Needs VERCEL_API_TOKEN and VERCEL_PROJECT_ID (and VERCEL_TEAM_ID for team projects).
// Without them, add the domain in the Vercel dashboard and tick "verified" in Ops.
export async function vercelAddDomain(domain: string): Promise<{ ok: boolean; verified: boolean; message: string }> {
  const token = process.env.VERCEL_API_TOKEN;
  const project = process.env.VERCEL_PROJECT_ID;
  if (!token || !project) return { ok: false, verified: false, message: "Vercel API not configured: add the domain in the Vercel dashboard." };
  const team = process.env.VERCEL_TEAM_ID ? `?teamId=${process.env.VERCEL_TEAM_ID}` : "";
  const res = await fetch(`https://api.vercel.com/v10/projects/${project}/domains${team}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ name: domain }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok && body?.error?.code !== "domain_already_in_use") return { ok: false, verified: false, message: body?.error?.message || "Vercel rejected the domain" };
  return { ok: true, verified: !!body.verified, message: body.verified ? "Connected" : "Added. The clinic must add the DNS record Vercel shows." };
}

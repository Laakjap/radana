// First-pass review checks that run before Ops approves a clinic or publishes
// a website. Rule-based for now; the advertising-language check is a
// starting list, not legal advice — get it reviewed by someone who knows the
// current Dental Council advertising rules.
import type { Tenant, SiteContent } from "./types";
import { normalizePhone } from "./phone";

export const MAPS_RE = /^https:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps|(www\.)?google\.[a-z.]+\/maps|maps\.google\.[a-z.]+)\//;

export interface Check {
  label: string;
  ok: boolean;
  detail: string;
  severity: "block" | "warn";
}

const AD_RISK = [
  "best", "no.1", "no 1", "number one", "#1", "guaranteed", "guarantee", "painless", "100%", "cheapest", "lowest price",
  "free treatment", "miracle", "permanent cure", "top dentist", "world class", "world-class",
];

const phoneOk = (p: string) => normalizePhone(p) !== null;
const emailOk = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

export function findAdRisk(text: string): string[] {
  const t = ` ${text.toLowerCase()} `;
  return AD_RISK.filter((w) => new RegExp(`[^a-z0-9]${w.replace(/[.#]/g, "\\$&")}[^a-z0-9]`).test(t));
}

function siteText(s: SiteContent) {
  return [
    s.tagline, s.about, s.seo.title, s.seo.description,
    ...s.services.map((x) => `${x.title} ${x.short}`),
    ...s.doctors.map((d) => `${d.bio} ${d.qualifications}`),
    ...s.faqs.map((f) => `${f.q} ${f.a}`),
    ...s.stories.map((x) => x.text),
  ].join(" \n ");
}

export function onboardingChecks(t: Tenant): Check[] {
  return [
    { label: "Registered name", ok: !!t.registeredName, detail: t.registeredName || "Missing", severity: "block" },
    { label: "Phone number", ok: phoneOk(t.contactNumber), detail: t.contactNumber || "Missing", severity: "block" },
    { label: "Email", ok: emailOk(t.email), detail: t.email || "Missing", severity: "block" },
    { label: "Brand name", ok: !!t.brandName, detail: t.brandName || "Missing", severity: "block" },
    { label: "Area and city", ok: !!t.location, detail: t.location || "Missing", severity: "block" },
    { label: "Google Maps link", ok: MAPS_RE.test(t.mapsLink), detail: t.mapsLink || "Missing", severity: "block" }, // BR-8
  ];
}

export function siteChecks(s: SiteContent): Check[] {
  const risky = findAdRisk(siteText(s));
  const missingReg = s.doctors.filter((d) => !d.regNo.trim());
  const storiesNoConsent = s.stories.filter((x) => !x.consent);
  const imgs = [s.logoUrl, s.heroImageUrl, ...s.gallery, ...s.doctors.map((d) => d.photoUrl)].filter(Boolean);
  const badImg = imgs.filter((u) => !/^https:\/\//.test(u));
  return [
    { label: "Clinic name and tagline", ok: !!s.displayName && !!s.tagline, detail: s.displayName || "Missing", severity: "block" },
    { label: "Phone number", ok: phoneOk(s.phone), detail: s.phone || "Missing", severity: "block" },
    { label: "Address and area", ok: !!s.address && !!s.area, detail: s.address ? `${s.address}, ${s.area}` : "Missing", severity: "block" },
    { label: "At least one doctor", ok: s.doctors.length > 0, detail: `${s.doctors.length} added`, severity: "block" },
    { label: "Doctor registration numbers", ok: missingReg.length === 0, detail: missingReg.length ? `Missing for ${missingReg.map((d) => d.name || "a doctor").join(", ")}` : "All present", severity: "warn" },
    { label: "At least three services", ok: s.services.length >= 3, detail: `${s.services.length} listed`, severity: "warn" },
    ...(s.template === "multibranch" ? [{ label: "Branches", ok: (s.branches ?? []).length >= 2, detail: `${(s.branches ?? []).length} added (Multi-branch needs at least two)`, severity: "warn" as const }] : []),
    { label: "Advertising wording", ok: risky.length === 0, detail: risky.length ? `Check: ${risky.map((w) => `"${w}"`).join(", ")}` : "No risky claims found", severity: "block" },
    { label: "Patient stories have consent", ok: storiesNoConsent.length === 0, detail: storiesNoConsent.length ? `${storiesNoConsent.length} without consent` : "OK", severity: "block" },
    { label: "Images load over https", ok: badImg.length === 0, detail: badImg.length ? `${badImg.length} image link(s) not https` : `${imgs.length} image(s)`, severity: "warn" },
    { label: "SEO title (30–60 characters)", ok: s.seo.title.length >= 30 && s.seo.title.length <= 60, detail: `${s.seo.title.length} characters`, severity: "warn" },
    { label: "SEO description (70–160 characters)", ok: s.seo.description.length >= 70 && s.seo.description.length <= 160, detail: `${s.seo.description.length} characters`, severity: "warn" },
    { label: "Google Maps link", ok: !!s.mapsLink, detail: s.mapsLink ? "Added" : "Missing", severity: "warn" },
  ];
}

export const blocking = (checks: Check[]) => checks.filter((c) => !c.ok && c.severity === "block");

// "Build with AI" in Ops: a custom website for a clinic (₹15,000 one-time, 3 rounds of
// changes, extra rounds ₹2,500). Ops chats with Claude; each answer is a new version.
// The HTML is cleaned before it is stored (no scripts, frames, forms or event handlers),
// and the clinic's real booking form is put where the design marks it. Only the clinic's
// public website facts are sent to the AI, never patient data.
import sanitizeHtml from "sanitize-html";
import { store } from "./store";
import { HttpError } from "./auth/errors";
import { audit, OPS } from "./tenants";
import { findAdRisk } from "./checks";
import { randomToken, sha256 } from "./auth/crypto";
import { appOrigin } from "./origin";
import { refreshSite } from "./cache";
import type { SiteContent, Tenant } from "./types";
import type { CustomSite, CustomMessage } from "./clinic/types";

export const CUSTOM_SITE_FEE = 15000;
export const EXTRA_ROUND_FEE = 2500;
export const BOOKING_MARK = '<div data-radana-booking=""></div>';
const MAX_HTML = 200_000;

const bad = (m: string): never => { throw new HttpError(422, m); };
const clean = (v: unknown, n: number) => String(v ?? "").replace(/<[^>]*>/g, "").trim().slice(0, n);

export type Builder = (system: string, prompt: string) => Promise<string>;
let builderOverride: Builder | null = null;
export function setBuilder(b: Builder | null) { builderOverride = b; }

const anthropic: Builder = async (system, prompt) => {
  const key = process.env.ANTHROPIC_API_KEY?.trim();
  if (!key) throw new HttpError(503, "Build with AI needs ANTHROPIC_API_KEY in Vercel.");
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_BUILD_MODEL?.trim() || "claude-sonnet-5-5",
      max_tokens: 16000,
      system,
      messages: [{ role: "user", content: prompt }],
    }),
  });
  if (!res.ok) {
    console.error("Anthropic API error", res.status, (await res.text().catch(() => "")).slice(0, 300));
    throw new HttpError(502, "The AI builder is busy. Try again in a minute.");
  }
  const j = (await res.json()) as { content?: { type: string; text?: string }[] };
  return (j.content ?? []).filter((b) => b.type === "text").map((b) => b.text ?? "").join("").trim();
};

const SYSTEM = `You design and write custom websites for Indian dental clinics.
Output: one HTML fragment and nothing else (no markdown fences, no explanation):
<style>…</style><div class="rc">…the whole page…</div>
Rules, always:
- Every CSS rule is scoped under .rc (e.g. ".rc h1 {…}"). The page sits on a CSS reset, so style headings, paragraphs, lists and links yourself. No @import, no external fonts or files, no url() except the image addresses given. Use system font stacks.
- No <script>, <iframe>, <form>, <input>, event handlers or JavaScript. Navigation uses in-page links (#about, #doctors, #book).
- Put exactly one ${BOOKING_MARK} inside the booking section with id="book". The clinic's real booking form appears there.
- Mobile first and responsive (it must look right at 380px wide and on desktop). Real <h1>-<h3> headings, alt text on every image, good contrast.
- Use only the facts given about the clinic. Never invent doctors, numbers, years, awards, prices, equipment or results.
- Indian dental advertising rules: no superlatives or comparisons (best, top, No.1, leading, world-class), no guarantees (painless, 100%, permanent), no discounts or free treatment.
- Images: only the image addresses given. Where a photo is missing, use a calm colour block, not a stock photo.
- Warm, plain English a patient in India understands.`;

function facts(t: Tenant, c: SiteContent) {
  const lines = [
    `Clinic: ${c.displayName || t.brandName}`,
    c.tagline && `Their headline: ${c.tagline}`,
    c.about && `About: ${c.about}`,
    [c.address, c.area, c.city].filter(Boolean).length && `Address: ${[c.address, c.area, c.city].filter(Boolean).join(", ")}`,
    c.mapsLink && `Google Maps link: ${c.mapsLink}`,
    c.phone && `Phone: ${c.phone}`, c.whatsapp && `WhatsApp: ${c.whatsapp}`, c.email && `Email: ${c.email}`,
    c.hours && `Hours: ${c.hours}${c.sundayRule ? `; Sunday: ${c.sundayRule}` : ""}`,
    c.doctors.length && `Doctors:\n${c.doctors.map((d) => `- ${d.name}, ${d.qualifications}${d.bio ? `: ${d.bio}` : ""}${d.photoUrl ? ` [photo: ${d.photoUrl}]` : ""}`).join("\n")}`,
    c.services.length && `Treatments:\n${c.services.map((s) => `- ${s.title}${s.short ? `: ${s.short}` : ""}`).join("\n")}`,
    c.faqs.length && `FAQs:\n${c.faqs.map((f) => `- Q: ${f.q} A: ${f.a}`).join("\n")}`,
    c.stories.filter((s) => s.consent).length && `Patient stories (consented):\n${c.stories.filter((s) => s.consent).map((s) => `- ${s.firstName}: ${s.text}`).join("\n")}`,
    c.logoUrl && `Logo image: ${c.logoUrl}`, c.heroImageUrl && `Main photo: ${c.heroImageUrl}`,
    c.gallery.length && `Gallery photos: ${c.gallery.join(", ")}`,
    c.brandColor && `Brand colour: ${c.brandColor}`,
  ];
  return lines.filter(Boolean).join("\n");
}

/** Removes anything that could run code or send data; keeps layout, text, images and scoped CSS. */
export function cleanHtml(raw: string, allowedImages: string[]) {
  let html = raw.replace(/^```(?:html)?\s*|\s*```$/g, "").trim();
  const styles: string[] = [];
  html = html.replace(/<style[^>]*>([\s\S]*?)<\/style>/gi, (_m, css: string) => { styles.push(css); return ""; });
  const imgOk = (src: string) => allowedImages.includes(src);
  const body = sanitizeHtml(html, {
    allowedTags: [
      "a", "abbr", "address", "article", "aside", "b", "blockquote", "br", "div", "em", "figcaption", "figure", "footer", "h1", "h2", "h3", "h4",
      "header", "hr", "i", "img", "li", "main", "nav", "ol", "p", "section", "small", "span", "strong", "sub", "sup", "table", "tbody", "td", "th",
      "thead", "tr", "ul", "details", "summary", "time", "picture", "svg", "path", "circle", "rect", "line", "polyline", "g",
    ],
    allowedAttributes: {
      "*": ["class", "id", "style", "aria-label", "aria-hidden", "role", "title", "lang", "data-radana-booking"],
      a: ["href", "target", "rel"], img: ["src", "alt", "width", "height", "loading"], time: ["datetime"],
      svg: ["viewbox", "width", "height", "fill", "stroke", "stroke-width", "xmlns"], path: ["d", "fill", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin"],
      circle: ["cx", "cy", "r", "fill", "stroke"], rect: ["x", "y", "width", "height", "rx", "fill", "stroke"], line: ["x1", "y1", "x2", "y2", "stroke"],
      polyline: ["points", "fill", "stroke"], g: ["fill", "stroke"], td: ["colspan", "rowspan"], th: ["colspan", "rowspan", "scope"],
    },
    allowedSchemes: ["https", "tel", "mailto"],
    allowedSchemesAppliedToAttributes: ["href", "src"],
    allowProtocolRelative: false,
    exclusiveFilter: (frame) => frame.tag === "img" && !imgOk(frame.attribs.src ?? ""),
    transformTags: { a: (tag, attribs) => ({ tagName: tag, attribs: attribs.target ? { ...attribs, rel: "noopener noreferrer" } : attribs }) },
    parser: { lowerCaseAttributeNames: true },
  });
  const css = styles.join("\n")
    .replace(/@import[^;]*;?/gi, "")
    .replace(/url\(\s*(['"]?)(.*?)\1\s*\)/gi, (m, _q, u: string) => (allowedImages.includes(u) ? m : "none"))
    .replace(/expression\s*\(|javascript:|behavior\s*:|-moz-binding/gi, "")
    .replace(/<\/?style[^>]*>/gi, "");
  let out = `${css.trim() ? `<style>${css.trim()}</style>` : ""}${body}`;
  const marks = (out.match(/<div data-radana-booking=""><\/div>/g) ?? []).length;
  if (marks === 0) out += `<section id="book" class="rc">${BOOKING_MARK}</section>`;
  if (marks > 1) { let seen = false; out = out.replace(/<div data-radana-booking=""><\/div>/g, (m) => (seen ? "" : ((seen = true), m))); }
  return out.slice(0, MAX_HTML);
}

/** Visible words only, for the advertising-rules check. */
export const visibleText = (html: string) => sanitizeHtml(html.replace(/<style[\s\S]*?<\/style>/gi, " "), { allowedTags: [], allowedAttributes: {} }).replace(/\s+/g, " ");

function imagesOf(c: SiteContent) {
  return [c.logoUrl, c.heroImageUrl, ...c.gallery, ...c.doctors.map((d) => d.photoUrl)].filter((u) => /^https:\/\//.test(u));
}

async function load(tenantId: string) {
  const t = await store.getTenant(tenantId);
  if (!t) throw new HttpError(404, "Clinic not found.");
  return t;
}
async function project(tenantId: string) {
  const p = await store.clinic.getCustomSite(tenantId);
  if (!p) throw new HttpError(404, "No custom website started for this clinic.");
  return p;
}
const say = (p: CustomSite, m: Omit<CustomMessage, "at">) => [...p.messages, { ...m, at: new Date().toISOString() }].slice(-200);

export async function startCustomSite(tenantId: string, briefIn: unknown) {
  const t = await load(tenantId);
  const brief = clean(briefIn, 3000);
  if (!brief) bad("Write the clinic's brief: the feel they want, colours, sites they like, anything special.");
  if (await store.clinic.getCustomSite(tenantId)) bad("This clinic already has a custom website project.");
  const p = await store.clinic.createCustomSite({ tenantId, brief });
  await audit(t.id, OPS, "Started a custom website (Build with AI)");
  return p;
}

/** Builds the next version. The first build is free; each later one uses a round. Past the included rounds, Ops confirms an extra paid round. */
export async function buildVersion(tenantId: string, requestIn: unknown, opts: { extraRound?: boolean } = {}) {
  const t = await load(tenantId);
  const p = await project(tenantId);
  if (p.status === "live" && !requestIn) bad("Say what to change.");
  const request = clean(requestIn, 2000);
  const versions = await store.clinic.listCustomVersions(p.id);
  const first = versions.length === 0;
  if (!first && !request) bad("Say what to change.");
  let roundsUsed = p.roundsUsed, extraRounds = p.extraRounds;
  if (!first) {
    if (roundsUsed >= p.roundsIncluded + extraRounds) {
      if (!opts.extraRound) throw new HttpError(402, `All ${p.roundsIncluded} included rounds are used. Tick "extra round" (₹${EXTRA_ROUND_FEE.toLocaleString("en-IN")}, billed to the clinic) to go on.`);
      extraRounds++;
    }
    roundsUsed++;
  }
  const content = t.site.published ?? t.site.draft;
  const last = versions[versions.length - 1];
  const history = p.messages.filter((m) => m.who !== "ai").slice(-8).map((m) => `${m.who === "clinic" ? "Clinic" : "Radana"}: ${m.text}`).join("\n");
  const prompt = [
    `Facts about the clinic:\n${facts(t, content)}`,
    `The clinic's brief:\n${p.brief}`,
    history && `Earlier requests:\n${history}`,
    last ? `Current version (v${last.n}):\n${last.html}\n\nMake this change and return the whole page again:\n${request}` : `Design the whole website now.${request ? `\nAlso: ${request}` : ""}`,
  ].filter(Boolean).join("\n\n");
  const raw = await (builderOverride ?? anthropic)(SYSTEM, prompt);
  const html = cleanHtml(raw, imagesOf(content));
  if (visibleText(html).trim().length < 200) throw new HttpError(502, "The AI builder came back with an empty page. Try again.");
  const n = (last?.n ?? 0) + 1;
  await store.clinic.addCustomVersion({ projectId: p.id, n, html, note: request || "First design" });
  const risky = findAdRisk(visibleText(html));
  let messages = p.messages;
  if (request) messages = say({ ...p, messages }, { who: "ops", text: request });
  messages = say({ ...p, messages }, { who: "ai", version: n, text: `v${n} ready.${risky.length ? ` Check the wording: ${risky.join(", ")} isn't allowed in dental ads.` : ""}` });
  const r = await store.clinic.updateCustomSite(p.id, { roundsUsed, extraRounds, messages, status: p.status === "live" ? "live" : "building" });
  await audit(t.id, OPS, `Built custom website v${n}${first ? "" : ` (round ${roundsUsed})`}`);
  return { project: r, version: n, warnings: risky };
}

/** A private link for the clinic to see the latest version and approve or ask for changes. */
export async function reviewLink(tenantId: string) {
  const p = await project(tenantId);
  if (!(await store.clinic.listCustomVersions(p.id)).length) bad("Build a first version before sending it to the clinic.");
  const token = randomToken();
  await store.clinic.updateCustomSite(p.id, { reviewHash: sha256(token), status: p.status === "live" ? "live" : "review" });
  await audit(tenantId, OPS, "Sent the custom website to the clinic for review (earlier review links stopped working)");
  return `${appOrigin()}/custom-review/${token}`;
}

export async function projectByReviewToken(token: string) {
  if (!/^[A-Za-z0-9_-]{20,}$/.test(token)) return null;
  const p = await store.clinic.getCustomSiteByReviewHash(sha256(token));
  if (!p) return null;
  const versions = await store.clinic.listCustomVersions(p.id);
  const t = await store.getTenant(p.tenantId);
  return t && versions.length ? { project: p, latest: versions[versions.length - 1], tenant: t } : null;
}

/** The clinic approves, or writes what to change (that becomes Ops' next request). */
export async function clinicReply(token: string, input: { approve?: unknown; text?: unknown }) {
  const found = await projectByReviewToken(token);
  if (!found) throw new HttpError(404, "This review link isn't valid any more.");
  const { project: p, latest } = found;
  const text = clean(input.text, 2000);
  if (!input.approve && !text) bad("Write what you'd like changed, or approve the design.");
  const messages = say(p, { who: "clinic", version: latest.n, text: input.approve ? `Approved v${latest.n}.${text ? ` ${text}` : ""}` : text });
  await store.clinic.updateCustomSite(p.id, { messages, status: input.approve ? "approved" : p.status === "live" ? "live" : "building" });
  await audit(p.tenantId, { type: "public", label: "Clinic review link" }, input.approve ? `Clinic approved custom website v${latest.n}` : `Clinic asked for changes to custom website v${latest.n}`);
}

export async function publishCustom(tenantId: string, nIn: unknown, now = new Date()) {
  const t = await load(tenantId);
  const p = await project(tenantId);
  const n = Number(nIn);
  const v = (await store.clinic.listCustomVersions(p.id)).find((x) => x.n === n);
  if (!v) bad("Pick a version to publish.");
  const risky = findAdRisk(visibleText(v!.html));
  if (risky.length) bad(`Can't publish: ${risky.join(", ")} isn't allowed in dental advertising. Ask for a change first.`);
  if (!t.site.published) bad("Publish the clinic's standard site first (it carries the SEO details and booking settings).");
  await store.clinic.updateCustomSite(p.id, { status: "live", publishedVersion: n, publishedHtml: v!.html, publishedAt: now.toISOString() });
  await refreshSite(t);
  await audit(t.id, OPS, `Published custom website v${n}`);
}

export async function unpublishCustom(tenantId: string) {
  const t = await load(tenantId);
  const p = await project(tenantId);
  await store.clinic.updateCustomSite(p.id, { status: "approved", publishedHtml: null, publishedVersion: null, publishedAt: null });
  await refreshSite(t);
  await audit(t.id, OPS, "Took the custom website down (the standard site shows again)");
}

/** For the public site: the live custom design, if any. Never fails the page. */
export async function liveCustomHtml(tenantId: string) {
  try { return (await store.clinic.getCustomSite(tenantId))?.publishedHtml ?? null; } catch { return null; }
}

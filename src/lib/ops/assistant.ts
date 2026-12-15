// The Ops assistant: Claude inside Ops. Patil asks in plain words ("who is overdue?",
// "move Radha's clinic to Pro", "change Smile Care's hours to 10 to 8").
//
// How it stays safe:
// - It reads only business data: clinics, plans, billing, usage counts, logins, activity,
//   leads and website text. No tool returns a patient's name, phone or notes, so no
//   patient data is ever sent to Anthropic.
// - It never changes anything by itself. A change comes back as a proposal card; it
//   runs only when Patil clicks Confirm. The card carries a signed, single-use,
//   15-minute token, so the browser can't alter what was proposed.
// - Every confirmed change is written to the activity log as "Ops (assistant)".
// - It can't change Radana's code or design. For those it saves a change request
//   that Patil passes on to be built.
import { createHmac, timingSafeEqual } from "crypto";
import { store } from "../store";
import { HttpError } from "../auth/errors";
import * as admin from "../admin";
import { audit, publicName, type Actor } from "../tenants";
import { PLANS, planLabel } from "../plans";
import { listLeads, markLead } from "../chat";
import { sanitizeSite } from "../site-ops";
import { refreshSite } from "../cache";
import { findAdRisk } from "../checks";
import { businessSummary, clinicUsage } from "./metrics";
import { allBilling, getBilling, grantFreeMonths, recordPayment, setBillingTerms, reminderLink, PAY_METHODS, BillingError } from "./billing";
import type { CarePlan, Plan, Tenant, TenantStatus } from "../types";

export const ASSISTANT_ACTOR: Actor = { type: "ops", label: "Ops (assistant)" };
export const ASSISTANT_PER_DAY = 300;
const PROPOSAL_TTL_MS = 15 * 60_000;
const MAX_ROUNDS = 8;

// ---------- Model plumbing (swappable in tests) ----------

export type TextBlock = { type: "text"; text: string };
export type ToolUse = { type: "tool_use"; id: string; name: string; input: Record<string, unknown> };
export type ToolResult = { type: "tool_result"; tool_use_id: string; content: string; is_error?: boolean };
export type Msg = { role: "user" | "assistant"; content: string | (TextBlock | ToolUse | ToolResult)[] };
export interface ToolDef { name: string; description: string; input_schema: Record<string, unknown> }
export type ModelFn = (req: { system: string; messages: Msg[]; tools: ToolDef[] }) => Promise<{ content: (TextBlock | ToolUse)[]; stop_reason: string }>;

let modelOverride: ModelFn | null = null;
export function setAssistantModel(m: ModelFn | null) { modelOverride = m; }

const anthropic: ModelFn = async ({ system, messages, tools }) => {
  const key = process.env.ANTHROPIC_API_KEY?.trim();
  if (!key) throw new HttpError(503, "The assistant needs ANTHROPIC_API_KEY in Vercel. Everything else in Ops works without it.");
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: process.env.ANTHROPIC_OPS_MODEL?.trim() || "claude-sonnet-5-5", max_tokens: 1500, system, messages, tools }),
  });
  if (!res.ok) {
    console.error("Ops assistant API error", res.status, (await res.text().catch(() => "")).slice(0, 300));
    throw new HttpError(502, "The assistant is busy. Try again in a minute.");
  }
  return (await res.json()) as { content: (TextBlock | ToolUse)[]; stop_reason: string };
};

// ---------- Helpers ----------

const PLAN_NAMES: Record<string, Plan> = { basic: "website", pro: "clinic", advanced: "clinic_pro", website: "website", clinic: "clinic", clinic_pro: "clinic_pro" };
const s = (v: unknown, max = 500) => String(v ?? "").trim().slice(0, max);

class ToolError extends Error {}
const no = (m: string): never => { throw new ToolError(m); };

/** Finds one clinic by id or (part of) its name. */
async function findClinic(ref: unknown): Promise<Tenant> {
  const q = s(ref, 120);
  if (!q) no("Say which clinic.");
  const byId = await store.getTenant(q);
  if (byId) return byId;
  const all = await store.listTenants();
  const low = q.toLowerCase();
  const exact = all.filter((t) => [publicName(t), t.brandName, t.registeredName, t.domain.subdomain].some((n) => n && n.toLowerCase() === low));
  if (exact.length === 1) return exact[0];
  const some = all.filter((t) => [publicName(t), t.brandName, t.registeredName, t.domain.subdomain].some((n) => n && n.toLowerCase().includes(low)));
  if (some.length === 1) return some[0];
  if (!some.length) no(`No clinic matches "${q}".`);
  return no(`"${q}" matches ${some.length} clinics: ${some.slice(0, 8).map((t) => `${publicName(t)} (${t.id})`).join(", ")}. Ask which one.`);
}

const fmtDate = (iso: string | null) => (iso ? iso.slice(0, 16).replace("T", " ") : "never");

// ---------- Tools ----------

const clinicArg = { type: "string", description: "Clinic name (or part of it) or clinic id" };
const obj = (props: Record<string, unknown>, required: string[] = []) => ({ type: "object", properties: props, required });

export const READ_TOOLS: ToolDef[] = [
  { name: "business_summary", description: "Radana's business today: clinics by status and plan, MRR/ARR, money collected, overdue, open leads, and the needs-attention list.", input_schema: obj({}) },
  { name: "list_clinics", description: "All clinics with plan, status, website, billing state and usage (appointments this week, bills and website requests in 30 days, AI notes, last activity).", input_schema: obj({ status: { type: "string", enum: ["draft", "pending_review", "changes_requested", "approved", "rejected", "suspended"] }, plan: { type: "string", enum: ["basic", "pro", "advanced"] }, search: { type: "string" } }) },
  { name: "clinic_details", description: "Everything about one clinic: details, plan, address, website status and main website text, Studio logins, usage, billing and payments, recent activity.", input_schema: obj({ clinic: clinicArg }, ["clinic"]) },
  { name: "billing_overview", description: "Subscription billing for every paying clinic: monthly price, paid until, state (paid, due soon, overdue, not started), last payment, WhatsApp reminder link.", input_schema: obj({}) },
  { name: "recent_activity", description: "The activity log (who changed what), newest first, for one clinic or all.", input_schema: obj({ clinic: clinicArg, limit: { type: "number" } }) },
  { name: "list_leads", description: "Leads left in the radana.in website chat (prospective clinics).", input_schema: obj({ include_done: { type: "boolean" } }) },
  { name: "list_change_requests", description: "Change requests saved for things that need building (code or design changes).", input_schema: obj({}) },
];

export const WRITE_TOOLS: ToolDef[] = [
  { name: "set_plan", description: "Change a clinic's plan (Basic ₹2,999, Pro ₹5,999, Advanced ₹9,999 per month) and optionally its care plan.", input_schema: obj({ clinic: clinicArg, plan: { type: "string", enum: ["basic", "pro", "advanced"] }, care_plan: { type: "string", enum: ["none", "basic", "growth"] } }, ["clinic", "plan"]) },
  { name: "suspend_clinic", description: "Suspend (site shows 'not available', data kept) or reinstate an approved clinic.", input_schema: obj({ clinic: clinicArg, suspend: { type: "boolean" } }, ["clinic", "suspend"]) },
  { name: "approve_clinic", description: "Approve a clinic that is in review. Creates the owner's Studio login and a setup link.", input_schema: obj({ clinic: clinicArg, note: { type: "string" } }, ["clinic"]) },
  { name: "request_changes", description: "Send a clinic in review back with a note of what to fix.", input_schema: obj({ clinic: clinicArg, note: { type: "string" } }, ["clinic", "note"]) },
  { name: "update_clinic_details", description: "Change a clinic's business details. Only pass the fields to change.", input_schema: obj({ clinic: clinicArg, brand_name: { type: "string" }, registered_name: { type: "string" }, phone: { type: "string" }, email: { type: "string" }, location: { type: "string", description: "Area, City" }, maps_link: { type: "string" } }, ["clinic"]) },
  { name: "edit_website", description: "Change text on a clinic's website draft. Only pass fields to change. Set publish true to publish straight away.", input_schema: obj({ clinic: clinicArg, tagline: { type: "string" }, about: { type: "string" }, hours: { type: "string" }, sunday_rule: { type: "string" }, phone: { type: "string" }, whatsapp: { type: "string" }, email: { type: "string" }, address: { type: "string" }, seo_title: { type: "string" }, seo_description: { type: "string" }, template: { type: "string", enum: ["classic", "modern", "warm", "premium", "specialist", "multibranch"] }, brand_color: { type: "string", description: "#RRGGBB" }, ai_chat: { type: "boolean", description: "the patient 'Ask us' AI chat on the website" }, publish: { type: "boolean" } }, ["clinic"]) },
  { name: "publish_website", description: "Publish the clinic's current website draft.", input_schema: obj({ clinic: clinicArg }, ["clinic"]) },
  { name: "take_website_offline", description: "Take a clinic's website offline (content kept).", input_schema: obj({ clinic: clinicArg }, ["clinic"]) },
  { name: "add_login", description: "Give someone a Studio login for a clinic (sends nothing; returns a setup link for Patil to share).", input_schema: obj({ clinic: clinicArg, email: { type: "string" }, role: { type: "string", enum: ["owner", "reception", "doctor", "staff"], description: "staff = website only; reception and doctor need Pro or Advanced" } }, ["clinic", "email", "role"]) },
  { name: "record_payment", description: "Record a subscription payment from a clinic to Radana. Moves 'paid until' forward by the months.", input_schema: obj({ clinic: clinicArg, amount_inr: { type: "number" }, months: { type: "number" }, method: { type: "string", enum: PAY_METHODS.filter((m) => m !== "free") }, ref: { type: "string", description: "UPI or bank reference" } }, ["clinic", "amount_inr", "months", "method"]) },
  { name: "grant_free_months", description: "Give a clinic free months (like a trial or goodwill).", input_schema: obj({ clinic: clinicArg, months: { type: "number" }, reason: { type: "string" } }, ["clinic", "months", "reason"]) },
  { name: "set_billing_terms", description: "Set a clinic's special monthly price (blank = list price), whether the setup fee is paid, or a billing note.", input_schema: obj({ clinic: clinicArg, price_inr: { type: "string" }, setup_fee_paid: { type: "boolean" }, note: { type: "string" } }, ["clinic"]) },
  { name: "mark_lead_done", description: "Mark a website-chat lead as handled, by its time stamp from list_leads.", input_schema: obj({ at: { type: "string" } }, ["at"]) },
  { name: "create_clinic", description: "Add a clinic Patil signed in person. It starts in review.", input_schema: obj({ brand_name: { type: "string" }, location: { type: "string" }, phone: { type: "string" }, email: { type: "string" }, plan: { type: "string", enum: ["basic", "pro", "advanced"] } }, ["brand_name"]) },
];

/** Saved straight away (it's only a note), no confirmation needed. */
const NOTE_TOOL: ToolDef = { name: "save_change_request", description: "When Patil asks for something Ops can't do (a code, design or new-feature change), save it as a change request to be built.", input_schema: obj({ title: { type: "string" }, detail: { type: "string" } }, ["title", "detail"]) };

export const ALL_TOOLS = [...READ_TOOLS, ...WRITE_TOOLS, NOTE_TOOL];
const isWrite = (name: string) => WRITE_TOOLS.some((t) => t.name === name);

export const REQUESTS_KEY = "ops_change_requests";
export interface ChangeRequest { at: string; title: string; detail: string; done: boolean }
export const listChangeRequests = async () => (await store.getState<ChangeRequest[]>(REQUESTS_KEY)) ?? [];

async function runRead(name: string, input: Record<string, unknown>, now: Date): Promise<unknown> {
  switch (name) {
    case "business_summary": {
      const x = await businessSummary(now);
      return {
        clinics: x.clinics, byPlan: x.byPlan, mrrInr: x.mrrInr, arrInr: x.arrInr, collectedThisMonthInr: x.collectedThisMonthInr,
        collected30dInr: x.collected30dInr, overdueInr: x.overdueInr, leadsOpen: x.leadsOpen,
        last30Days: { newClinics: sum(x.series.newClinics), leads: sum(x.series.leads), websiteRequests: sum(x.series.websiteRequests) },
        needsAttention: x.attention.slice(0, 25).map((a) => a.text),
      };
    }
    case "list_clinics": {
      const plan = PLAN_NAMES[s(input.plan)] as Plan | undefined;
      const list = await store.listTenants({ status: (s(input.status) || undefined) as TenantStatus | undefined, plan, search: s(input.search) || undefined });
      const billing = await allBilling();
      const rows = [];
      for (const t of list.slice(0, 60)) rows.push(await clinicUsage(t, billing[t.id], now));
      return rows.map(({ id, name, planLabel: p, status, demo, website, siteChangesWaiting, logins, appointments7d, bills30d, billed30dInr, websiteRequests30d, aiNotesThisMonth, lastActivityAt, health, billing: b }) =>
        ({ id, name, plan: p, status, demo, website, siteChangesWaiting, logins, appointments7d, bills30d, billed30dInr, websiteRequests30d, aiNotesThisMonth, lastActivityAt, health, billing: `${b.label}${b.paidUntil ? ` until ${b.paidUntil}` : ""}, ₹${b.monthlyInr}/month` }));
    }
    case "clinic_details": {
      const t = await findClinic(input.clinic);
      const b = await getBilling(t.id);
      const [u, logins, acts] = await Promise.all([clinicUsage(t, b, now), admin.listClinicLogins(t.id), store.listAudit({ tenantId: t.id })]);
      const d = t.site.draft;
      return {
        id: t.id, name: publicName(t), registeredName: t.registeredName, status: t.status, phone: t.contactNumber, email: t.email,
        location: t.location, mapsLink: t.mapsLink, plan: planLabel(t.plan), carePlan: t.carePlan, modules: t.modules,
        createdAt: t.createdAt, reviewNote: t.reviewNote,
        address: { subdomain: t.domain.subdomain, customDomain: t.domain.customDomain, customVerified: t.domain.customVerified },
        website: { state: u.website, changesWaitingReview: t.site.pendingReview, version: t.site.version, publishedAt: t.site.publishedAt,
          draft: { template: d.template, brandColor: d.brandColor, tagline: d.tagline, about: d.about, hours: d.hours, sundayRule: d.sundayRule, phone: d.phone, whatsapp: d.whatsapp, email: d.email, address: d.address, seoTitle: d.seo.title, seoDescription: d.seo.description, doctors: d.doctors.map((x) => x.name).filter(Boolean), services: d.services.map((x) => x.title).filter(Boolean) } },
        logins: logins.map((l) => ({ email: l.login.email, role: l.membership.role, passwordSet: l.login.hasPassword, lastSignIn: fmtDate(l.login.lastSignInAt) })),
        usage: { appointments7d: u.appointments7d, visitsSigned30d: u.visitsSigned30d, bills30d: u.bills30d, billed30dInr: u.billed30dInr, websiteRequests30d: u.websiteRequests30d, aiNotesThisMonth: `${u.aiNotesThisMonth} of ${u.aiNotesIncluded}`, health: u.health, lastActivity: fmtDate(u.lastActivityAt) },
        billing: { ...u.billing, specialPrice: b.priceInr, setupFeePaid: b.setupFeePaid, note: b.note, payments: b.payments.slice(0, 10) },
        recentActivity: acts.slice(0, 15).map((a) => `${fmtDate(a.at)} ${a.actorLabel}: ${a.action}`),
      };
    }
    case "billing_overview": {
      const [tenants, billing] = await Promise.all([store.listTenants({ status: "approved" }), allBilling()]);
      const rows = [];
      for (const t of tenants) {
        const u = await clinicUsage(t, billing[t.id], now);
        if (u.demo) continue;
        const b = billing[t.id];
        rows.push({ clinic: u.name, plan: u.planLabel, monthlyInr: u.billing.monthlyInr, state: u.billing.label, paidUntil: u.billing.paidUntil, lastPayment: b?.payments[0] ?? null, whatsappReminder: b || u.billing.state !== "no_charge" ? reminderLink(t, b ?? { priceInr: null, paidUntil: null, setupFeePaid: false, payments: [], note: "" }, now) : null });
      }
      return rows;
    }
    case "recent_activity": {
      const t = input.clinic ? await findClinic(input.clinic) : null;
      const rows = await store.listAudit(t ? { tenantId: t.id } : undefined);
      const lim = Math.min(Math.max(Number(input.limit) || 30, 1), 100);
      return rows.slice(0, lim).map((a) => `${fmtDate(a.at)} ${a.actorLabel}: ${a.action}`);
    }
    case "list_leads":
      return (await listLeads()).filter((l) => input.include_done || !l.done);
    case "list_change_requests":
      return listChangeRequests();
  }
  return no(`Unknown tool ${name}.`);
}
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

// ---------- Proposals: describe, sign, confirm ----------

export interface Proposal { id: string; tool: string; summary: string; token: string }

async function describe(name: string, i: Record<string, unknown>): Promise<string> {
  const c = i.clinic ? publicName(await findClinic(i.clinic)) : "";
  switch (name) {
    case "set_plan": return `Move ${c} to ${planLabel(PLAN_NAMES[s(i.plan)] ?? "website")}${i.care_plan ? `, care plan ${s(i.care_plan)}` : ""}`;
    case "suspend_clinic": return i.suspend ? `Suspend ${c} (website shows "not available", data kept)` : `Reinstate ${c}`;
    case "approve_clinic": return `Approve ${c} and create the owner's Studio login`;
    case "request_changes": return `Send ${c} back for changes: "${s(i.note, 200)}"`;
    case "update_clinic_details": return `Update ${c}: ${Object.entries(i).filter(([k]) => k !== "clinic").map(([k, v]) => `${k.replace(/_/g, " ")} → ${s(v, 80)}`).join("; ")}`;
    case "edit_website": return `Edit ${c}'s website: ${Object.entries(i).filter(([k]) => !["clinic", "publish"].includes(k)).map(([k, v]) => `${k.replace(/_/g, " ")} → "${s(v, 80)}"`).join("; ")}${i.publish ? ", then publish" : " (draft only)"}`;
    case "publish_website": return `Publish ${c}'s website draft`;
    case "take_website_offline": return `Take ${c}'s website offline`;
    case "add_login": return `Add ${s(i.email)} to ${c} as ${s(i.role)}`;
    case "record_payment": return `Record ₹${Number(i.amount_inr).toLocaleString("en-IN")} from ${c} by ${s(i.method)} for ${Number(i.months)} month(s)${i.ref ? ` (ref ${s(i.ref, 40)})` : ""}`;
    case "grant_free_months": return `Give ${c} ${Number(i.months)} free month(s): ${s(i.reason, 120)}`;
    case "set_billing_terms": return `Billing for ${c}: ${[i.price_inr !== undefined ? `price ${s(i.price_inr) ? `₹${s(i.price_inr)}/month` : "list price"}` : "", i.setup_fee_paid !== undefined ? `setup fee ${i.setup_fee_paid ? "paid" : "not paid"}` : "", i.note ? `note "${s(i.note, 80)}"` : ""].filter(Boolean).join(", ")}`;
    case "mark_lead_done": return `Mark the lead from ${s(i.at)} as done`;
    case "create_clinic": return `Add clinic ${s(i.brand_name)}${i.location ? `, ${s(i.location)}` : ""} on ${planLabel(PLAN_NAMES[s(i.plan)] ?? "website")} (starts in review)`;
  }
  return name;
}

function secret() {
  const k = process.env.SESSION_SECRET?.trim();
  if (!k) throw new HttpError(503, "SESSION_SECRET is not set.");
  return k;
}
const b64 = (x: string) => Buffer.from(x).toString("base64url");
function sign(payload: object) {
  const body = b64(JSON.stringify(payload));
  return `${body}.${createHmac("sha256", secret()).update(`opsai.${body}`).digest("base64url")}`;
}
function unsign(token: string): { tool: string; input: Record<string, unknown>; exp: number; n: string } {
  const [body, mac] = String(token).split(".");
  if (!body || !mac) throw new HttpError(400, "That change can't be confirmed.");
  const want = createHmac("sha256", secret()).update(`opsai.${body}`).digest();
  const got = Buffer.from(mac, "base64url");
  if (got.length !== want.length || !timingSafeEqual(got, want)) throw new HttpError(400, "That change can't be confirmed.");
  return JSON.parse(Buffer.from(body, "base64url").toString());
}

/** Runs a confirmed change. Returns a short line for the chat. */
export async function confirmProposal(token: unknown, origin: string, now = new Date()): Promise<{ ok: true; message: string }> {
  const p = unsign(String(token ?? ""));
  if (now.getTime() > p.exp) throw new HttpError(410, "This proposal expired. Ask again.");
  if (!isWrite(p.tool)) throw new HttpError(400, "That change can't be confirmed.");
  if ((await store.hit(`opsai-confirm:${p.n}`)) > 1) throw new HttpError(409, "This change was already done.");
  try {
    return { ok: true, message: await execute(p.tool, p.input, origin, now) };
  } catch (e) {
    if (e instanceof ToolError || e instanceof admin.AdminError || e instanceof BillingError) throw new HttpError(422, (e as Error).message);
    throw e;
  }
}

async function execute(name: string, i: Record<string, unknown>, origin: string, now: Date): Promise<string> {
  const A = ASSISTANT_ACTOR;
  const note = async (t: Tenant | null, what: string) => audit(t?.id ?? null, A, `Assistant: ${what}`);
  if (name === "mark_lead_done") { await markLead(s(i.at), true); await note(null, `marked lead ${s(i.at)} done`); return "Lead marked done."; }
  if (name === "create_clinic") {
    const t = await admin.createClinic({ brandName: s(i.brand_name, 120), location: s(i.location, 120), contactNumber: s(i.phone, 20), email: s(i.email, 120), plan: PLAN_NAMES[s(i.plan)] ?? "website", carePlan: "none" });
    await note(t, "created clinic");
    return `Added ${publicName(t)}. It's in review: open it in Clinics to approve.`;
  }
  const t = await findClinic(i.clinic);
  const n = publicName(t);
  switch (name) {
    case "set_plan": {
      const plan = PLAN_NAMES[s(i.plan)] ?? no("Unknown plan.");
      await admin.savePlan(t.id, plan, (s(i.care_plan) || t.carePlan) as CarePlan, { ...t.modules, website: t.modules.website || plan === "website" });
      await note(t, `plan → ${planLabel(plan)}`);
      return `${n} is now on ${planLabel(plan)} (₹${PLANS[plan].priceInr?.toLocaleString("en-IN")}/month).`;
    }
    case "suspend_clinic":
      await admin.setSuspended(t.id, i.suspend === true);
      await note(t, i.suspend ? "suspended" : "reinstated");
      return i.suspend ? `${n} is suspended.` : `${n} is reinstated.`;
    case "approve_clinic": {
      const r = await admin.approveClinic(t.id, s(i.note, 1000), now);
      await note(t, "approved");
      return r.token ? `${n} is approved. Send the owner this setup link (works once, 7 days): ${origin}/studio/setup#${r.token}` : `${n} is approved.`;
    }
    case "request_changes":
      await admin.requestChanges(t.id, s(i.note, 1000));
      await note(t, "asked for changes");
      return `${n} was sent back with your note.`;
    case "update_clinic_details": {
      const f: Record<string, string> = {};
      const map: Record<string, string> = { brand_name: "brandName", registered_name: "registeredName", phone: "contactNumber", email: "email", location: "location", maps_link: "mapsLink" };
      for (const [k, v] of Object.entries(map)) if (i[k] !== undefined) f[v] = s(i[k], 300);
      if (!Object.keys(f).length) no("Nothing to change.");
      await admin.saveClinicDetails(t.id, f);
      await note(t, `updated ${Object.keys(f).join(", ")}`);
      return `${n}'s details are updated.`;
    }
    case "edit_website": {
      const d = t.site.draft;
      const pick = (k: string) => (i[k] !== undefined ? s(i[k], 2000) : undefined);
      const next = sanitizeSite({
        ...d,
        tagline: pick("tagline") ?? d.tagline, about: pick("about") ?? d.about, hours: pick("hours") ?? d.hours, sundayRule: pick("sunday_rule") ?? d.sundayRule,
        phone: pick("phone") ?? d.phone, whatsapp: pick("whatsapp") ?? d.whatsapp, email: pick("email") ?? d.email, address: pick("address") ?? d.address,
        template: pick("template") ?? d.template, brandColor: pick("brand_color") ?? d.brandColor,
        aiChat: typeof i.ai_chat === "boolean" ? i.ai_chat : d.aiChat,
        seo: { ...d.seo, title: pick("seo_title") ?? d.seo.title, description: pick("seo_description") ?? d.seo.description },
      }, d);
      const risky = findAdRisk([next.tagline, next.about, next.seo.title, next.seo.description].join(" "));
      if (risky.length) no(`That wording breaks Indian dental advertising rules (${risky.join(", ")}). Reword it.`);
      t.site.draft = next;
      await store.saveTenant(t);
      await refreshSite(t);
      await note(t, `edited website draft (${Object.keys(i).filter((k) => !["clinic", "publish"].includes(k)).join(", ")})`);
      if (i.publish) { await admin.publish(t.id); return `${n}'s website is updated and published.`; }
      return `${n}'s website draft is updated. Say "publish it" when you're happy.`;
    }
    case "publish_website": await admin.publish(t.id); await note(t, "published website"); return `${n}'s website is published.`;
    case "take_website_offline": await admin.takeOffline(t.id); await note(t, "took website offline"); return `${n}'s website is offline.`;
    case "add_login": {
      const role = (admin.OPS_ROLES as readonly string[]).includes(s(i.role)) ? (s(i.role) as admin.OpsRole) : "staff";
      const r = await admin.addLogin(t.id, s(i.email, 120), role, now);
      await note(t, `added ${role} login`);
      return r.token ? `Added ${r.login.email}. Their setup link (works once, 7 days): ${origin}/studio/setup#${r.token}` : `Added ${r.login.email}; they already have a password.`;
    }
    case "record_payment": {
      const b = await recordPayment(t, { amountInr: i.amount_inr, months: i.months, method: i.method, ref: i.ref }, now, A);
      return `Recorded. ${n} is paid until ${b.paidUntil}.`;
    }
    case "grant_free_months": {
      const b = await grantFreeMonths(t, i.months, i.reason, now, A);
      return `Done. ${n} is covered until ${b.paidUntil}.`;
    }
    case "set_billing_terms": {
      await setBillingTerms(t, { priceInr: i.price_inr, setupFeePaid: i.setup_fee_paid, note: i.note }, A);
      return `${n}'s billing terms are saved.`;
    }
  }
  return no(`Unknown change ${name}.`);
}

// ---------- The chat turn ----------

export type ChatIn = { role: "user" | "assistant"; text: string };
export interface ChatOut { reply: string; proposals: Proposal[]; looked: string[] }

function system(now: Date) {
  return `You are the Radana Ops assistant, working for Patil, the founder of Radana (radana.in): software for Indian dental clinics.
Today is ${now.toISOString().slice(0, 10)} (India time is UTC+5:30).

Radana's plans, per clinic per month before 18% GST: Basic ₹2,999 (website on <name>.radana.in, website and WhatsApp bookings, Google set-up); Pro ₹5,999 (Basic plus clinic software for reception, doctors and owner, up to 3 chairs, e-bills); Advanced ₹9,999 (Pro plus AI visit notes, 150 a month, AI receptionist 200 minutes then ₹12/min, no chair limit). Setup ₹4,999 once; custom website ₹15,000. Care plans (website upkeep): none, basic, growth.

How you work:
- Look things up with the tools before answering. Never guess numbers, names or dates.
- To change anything, call the matching change tool. It does NOT change anything yet: Patil sees a card and clicks Confirm. So after proposing, say in one line what will happen when he confirms. Don't say it's done.
- If a clinic name is ambiguous, ask which one.
- You can't change Radana's code, design or features. If he asks for that, say so in one line and save it with save_change_request.
- You never see patient names, phones or notes, and must not ask for them.
- Website wording must follow Indian dental advertising rules: no "best", "top", "No.1", "painless", "100%", guarantees, or discounts.
- Answer like a sharp operations colleague: short, plain English, numbers in ₹ with Indian commas, lists only when comparing several clinics. No emojis.`;
}

export async function chat(turnsIn: unknown, now = new Date()): Promise<ChatOut> {
  const turns = (Array.isArray(turnsIn) ? turnsIn : []).slice(-20)
    .map((t) => ({ role: (t as ChatIn)?.role === "assistant" ? "assistant" : "user", text: s((t as ChatIn)?.text, 4000) }) as ChatIn)
    .filter((t) => t.text);
  if (!turns.length || turns.at(-1)!.role !== "user") throw new HttpError(422, "Ask something.");
  if ((await store.hit(`opsai:${now.toISOString().slice(0, 10)}`)) > ASSISTANT_PER_DAY) throw new HttpError(429, "That's the assistant's limit for today.");

  // Anthropic needs alternating roles starting with the user.
  const messages: Msg[] = [];
  for (const t of turns) {
    const last = messages.at(-1);
    if (last && last.role === t.role) last.content = `${last.content}\n\n${t.text}`;
    else if (messages.length || t.role === "user") messages.push({ role: t.role, content: t.text });
  }
  const model = modelOverride ?? anthropic;
  const proposals: Proposal[] = [];
  const looked: string[] = [];
  const sys = system(now);
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const r = await model({ system: sys, messages, tools: ALL_TOOLS });
    const uses = r.content.filter((b): b is ToolUse => b.type === "tool_use");
    const text = r.content.filter((b): b is TextBlock => b.type === "text").map((b) => b.text).join("\n").trim();
    if (!uses.length) return { reply: text || (proposals.length ? "Confirm the change below." : "Done."), proposals, looked };
    messages.push({ role: "assistant", content: r.content });
    const results: ToolResult[] = [];
    for (const u of uses) {
      try {
        const input = (u.input && typeof u.input === "object" ? u.input : {}) as Record<string, unknown>;
        if (u.name === NOTE_TOOL.name) {
          const list = await listChangeRequests();
          list.unshift({ at: now.toISOString(), title: s(input.title, 120), detail: s(input.detail, 2000), done: false });
          await store.setState(REQUESTS_KEY, list.slice(0, 200));
          await audit(null, ASSISTANT_ACTOR, `Saved change request: ${s(input.title, 120)}`);
          looked.push("Saved a change request");
          results.push({ type: "tool_result", tool_use_id: u.id, content: "Saved. It shows under Change requests in the assistant page." });
        } else if (isWrite(u.name)) {
          const summary = await describe(u.name, input); // also checks the clinic exists
          const n = `${now.getTime().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
          proposals.push({ id: n, tool: u.name, summary, token: sign({ tool: u.name, input, exp: now.getTime() + PROPOSAL_TTL_MS, n }) });
          results.push({ type: "tool_result", tool_use_id: u.id, content: `Proposed, not done yet: "${summary}". Patil must click Confirm.` });
        } else if (READ_TOOLS.some((t) => t.name === u.name)) {
          looked.push(u.name.replace(/_/g, " "));
          results.push({ type: "tool_result", tool_use_id: u.id, content: JSON.stringify(await runRead(u.name, input, now)).slice(0, 60_000) });
        } else {
          results.push({ type: "tool_result", tool_use_id: u.id, content: `Unknown tool ${u.name}.`, is_error: true });
        }
      } catch (e) {
        if (!(e instanceof ToolError)) console.error("Ops assistant tool", u.name, e);
        results.push({ type: "tool_result", tool_use_id: u.id, content: e instanceof ToolError ? e.message : "That didn't work.", is_error: true });
      }
    }
    messages.push({ role: "user", content: results });
  }
  return { reply: "That took too many steps. Try asking in smaller pieces.", proposals, looked };
}

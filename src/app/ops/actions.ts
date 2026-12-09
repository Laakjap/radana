"use server";
// Ops server actions. Every action re-checks the Ops session.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { store } from "@/lib/store";
import { requireOps } from "@/lib/ops-guard";
import { audit, newTenant, uniqueSlug, seedSiteFromOnboarding } from "@/lib/tenants";
import { slugify, RESERVED_SLUGS } from "@/lib/site-defaults";
import { onboardingChecks, blocking } from "@/lib/checks";
import { publishDraft, restoreVersion, vercelAddDomain } from "@/lib/site-ops";
import type { Plan, BookingRequest } from "@/lib/types";

const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

async function load(id: string) {
  await requireOps();
  const t = await store.getTenant(id);
  if (!t) throw new Error("Clinic not found");
  return t;
}
const done = (id: string, tab = "overview") => {
  revalidatePath(`/ops/clinics/${id}`);
  revalidatePath("/ops");
  redirect(`/ops/clinics/${id}?tab=${tab}`);
};
const fail = (id: string, tab: string, msg: string) => redirect(`/ops/clinics/${id}?tab=${tab}&error=${encodeURIComponent(msg)}`);

// Create a clinic yourself (e.g. a doctor you signed in person) and skip public onboarding.
export async function createClinic(f: FormData) {
  await requireOps();
  const name = s(f, "brandName");
  if (!name) redirect("/ops?error=" + encodeURIComponent("Clinic name is required"));
  const t = newTenant({
    registeredName: s(f, "registeredName") || name,
    brandName: name,
    contactNumber: s(f, "contactNumber"),
    email: s(f, "email"),
    location: s(f, "location"),
    plan: (s(f, "plan") === "ai" ? "ai" : "core") as Plan,
    modules: { tool: f.get("tool") === "on", website: true, voice: false },
    carePlan: f.get("carePlan") === "on",
  });
  t.domain.subdomain = await uniqueSlug(name);
  seedSiteFromOnboarding(t);
  await store.saveTenant(t);
  await audit(t.id, "ops", "Created clinic in Ops");
  redirect(`/ops/clinics/${t.id}`);
}

export async function saveOnboardingFields(f: FormData) {
  const id = s(f, "id");
  const t = await load(id);
  for (const k of ["registeredName", "brandName", "contactNumber", "email", "location", "mapsLink"] as const) t[k] = s(f, k);
  seedSiteFromOnboarding(t);
  await store.saveTenant(t);
  await audit(id, "ops", "Edited clinic details");
  done(id);
}

export async function approve(f: FormData) {
  const id = s(f, "id");
  const t = await load(id);
  const blockers = blocking(onboardingChecks(t));
  if (blockers.length) fail(id, "overview", `Can't approve yet: ${blockers.map((b) => b.label).join(", ")}`);
  t.status = "approved";
  t.reviewedAt = new Date().toISOString();
  t.reviewNote = s(f, "note") || null;
  t.credentialsIssued = true;
  if (!t.domain.subdomain) t.domain.subdomain = await uniqueSlug(t.brandName || t.registeredName, t.id);
  await store.saveTenant(t);
  await audit(id, "ops", "Approved clinic and issued Studio link");
  done(id);
}

export async function requestChanges(f: FormData) {
  const id = s(f, "id");
  const t = await load(id);
  const note = s(f, "note");
  if (!note) fail(id, "overview", "Write what the clinic needs to change.");
  t.status = "changes_requested";
  t.reviewedAt = new Date().toISOString();
  t.reviewNote = note;
  await store.saveTenant(t);
  await audit(id, "ops", `Requested changes: ${note}`);
  done(id);
}

export async function reject(f: FormData) {
  const id = s(f, "id");
  const t = await load(id);
  t.status = "rejected";
  t.reviewedAt = new Date().toISOString();
  t.reviewNote = s(f, "note") || "Rejected";
  await store.saveTenant(t);
  await audit(id, "ops", `Rejected: ${t.reviewNote}`);
  done(id);
}

export async function setSuspended(f: FormData) {
  const id = s(f, "id");
  const t = await load(id);
  const suspend = s(f, "suspend") === "1";
  t.status = suspend ? "suspended" : "approved";
  await store.saveTenant(t);
  await audit(id, "ops", suspend ? "Suspended clinic (site taken offline, data kept)" : "Reactivated clinic");
  done(id, "plan");
}

export async function savePlan(f: FormData) {
  const id = s(f, "id");
  const t = await load(id);
  t.plan = s(f, "plan") === "ai" ? "ai" : "core";
  t.carePlan = f.get("carePlan") === "on";
  t.modules = { tool: f.get("tool") === "on", website: f.get("website") === "on", voice: f.get("voice") === "on" };
  await store.saveTenant(t);
  await audit(id, "ops", `Plan ${t.plan}, care plan ${t.carePlan ? "on" : "off"}, modules: ${Object.entries(t.modules).filter(([, v]) => v).map(([k]) => k).join(", ") || "none"}`);
  done(id, "plan");
}

export async function saveDomain(f: FormData) {
  const id = s(f, "id");
  const t = await load(id);
  const sub = slugify(s(f, "subdomain"));
  if (!sub || RESERVED_SLUGS.has(sub)) fail(id, "plan", "That subdomain is reserved or empty.");
  const taken = await store.getTenantBySlug(sub);
  if (taken && taken.id !== id) fail(id, "plan", "That subdomain is already used by another clinic.");
  const custom = s(f, "customDomain").toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  if (custom && !/^([a-z0-9-]+\.)+[a-z]{2,}$/.test(custom)) fail(id, "plan", "Custom domain looks wrong. Use e.g. www.clinic.in");
  if (custom) {
    const other = await store.getTenantByDomain(custom);
    if (other && other.id !== id) fail(id, "plan", "That domain is connected to another clinic.");
  }
  const changedCustom = custom !== t.domain.customDomain;
  t.domain.subdomain = sub;
  t.domain.customDomain = custom;
  let note = "";
  if (changedCustom) {
    t.domain.customVerified = false;
    if (custom) {
      const r = await vercelAddDomain(custom);
      t.domain.customVerified = r.verified;
      note = ` (${r.message})`;
    }
  } else {
    t.domain.customVerified = f.get("customVerified") === "on";
  }
  await store.saveTenant(t);
  await audit(id, "ops", `Domain: ${sub} / ${custom || "no custom domain"}${note}`);
  done(id, "plan");
}

export async function publish(f: FormData) {
  const id = s(f, "id");
  const t = await load(id);
  const r = publishDraft(t, "ops");
  if (!r.ok) fail(id, "website", r.error);
  await store.saveTenant(t);
  await audit(id, "ops", "Published website");
  done(id, "website");
}

export async function unpublish(f: FormData) {
  const id = s(f, "id");
  const t = await load(id);
  t.site.published = null;
  await store.saveTenant(t);
  await audit(id, "ops", "Took website offline");
  done(id, "website");
}

export async function restore(f: FormData) {
  const id = s(f, "id");
  const t = await load(id);
  if (!restoreVersion(t, s(f, "versionId"))) fail(id, "website", "Version not found");
  await store.saveTenant(t);
  await audit(id, "ops", "Restored an older version into the draft");
  done(id, "website");
}

export async function setBookingStatus(f: FormData) {
  const id = s(f, "id");
  await load(id);
  await store.updateBooking(s(f, "bookingId"), { status: s(f, "status") as BookingRequest["status"] });
  done(id, "bookings");
}

export async function rotateLinks(f: FormData) {
  const id = s(f, "id");
  const t = await load(id);
  const { token } = await import("@/lib/site-defaults");
  t.studioToken = token();
  t.site.previewToken = token();
  await store.saveTenant(t);
  await audit(id, "ops", "Issued new Studio and preview links (old links stop working)");
  done(id, "overview");
}

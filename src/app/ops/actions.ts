"use server";
// Ops server actions: thin wrappers around lib/admin.ts. Every action re-checks the Ops session.
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { requireOps } from "@/lib/auth/ops";
import { setFlash } from "@/lib/auth/flash";
import * as admin from "@/lib/admin";
import * as billing from "@/lib/ops/billing";
import { setFeature } from "@/lib/features";
import type { BookingStatus, CarePlan, Plan } from "@/lib/types";

const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const on = (f: FormData, k: string) => f.get(k) === "on";

function origin() {
  const h = headers();
  return process.env.APP_ORIGIN || `${h.get("x-forwarded-proto") || "http"}://${h.get("host")}`;
}

/** Runs an Ops action; business errors come back to the same tab as a message. */
async function run(id: string, tab: string, fn: () => Promise<unknown>) {
  await requireOps();
  let error = "";
  try {
    await fn();
  } catch (e) {
    if (e instanceof admin.AdminError) error = e.message;
    else throw e;
  }
  revalidatePath("/ops", "layout");
  if (id) revalidatePath(`/ops/clinics/${id}`);
  const base = id ? `/ops/clinics/${id}?tab=${tab}` : `/ops/${tab}?x=1`;
  redirect(error ? `${base}&error=${encodeURIComponent(error)}` : base);
}

async function flashSetup(tenantId: string, r: { token: string | null; login: { email: string } }, phone: string) {
  if (!r.token) return;
  await setFlash({ kind: "setup", tenantId, email: r.login.email, url: `${origin()}/studio/setup#${r.token}`, phone });
}

export async function createClinic(f: FormData) {
  await requireOps();
  let id = "";
  let error = "";
  try {
    const t = await admin.createClinic({
      brandName: s(f, "brandName"), registeredName: s(f, "registeredName"), contactNumber: s(f, "contactNumber"),
      email: s(f, "email"), location: s(f, "location"), mapsLink: s(f, "mapsLink"),
      plan: s(f, "plan") as Plan, carePlan: s(f, "carePlan") as CarePlan,
    });
    id = t.id;
  } catch (e) {
    if (e instanceof admin.AdminError) error = e.message;
    else throw e;
  }
  redirect(error ? `/ops/clinics?error=${encodeURIComponent(error)}` : `/ops/clinics/${id}`);
}

export const saveOnboardingFields = async (f: FormData) =>
  run(s(f, "id"), "overview", () => admin.saveClinicDetails(s(f, "id"), Object.fromEntries(["registeredName", "brandName", "contactNumber", "email", "location", "mapsLink"].map((k) => [k, s(f, k)]))));

export const approve = async (f: FormData) =>
  run(s(f, "id"), "logins", async () => {
    const r = await admin.approveClinic(s(f, "id"), s(f, "note"));
    await flashSetup(r.tenant.id, r, r.tenant.contactNumber);
  });

export const requestChanges = async (f: FormData) => run(s(f, "id"), "overview", () => admin.requestChanges(s(f, "id"), s(f, "note")));
export const reject = async (f: FormData) => run(s(f, "id"), "overview", () => admin.rejectClinic(s(f, "id"), s(f, "note")));
export const setSuspended = async (f: FormData) => run(s(f, "id"), "plan", () => admin.setSuspended(s(f, "id"), s(f, "suspend") === "1"));

export const savePlan = async (f: FormData) =>
  run(s(f, "id"), "plan", () =>
    admin.savePlan(s(f, "id"), s(f, "plan") as Plan, s(f, "carePlan") as CarePlan, { website: on(f, "website"), tool: on(f, "tool"), voice: on(f, "voice") }));

export const saveDomain = async (f: FormData) =>
  run(s(f, "id"), "plan", () => admin.saveDomain(s(f, "id"), { subdomain: s(f, "subdomain"), customDomain: s(f, "customDomain"), customVerified: on(f, "customVerified") }));

export const publish = async (f: FormData) => run(s(f, "id"), "website", () => admin.publish(s(f, "id")));
export const unpublish = async (f: FormData) => run(s(f, "id"), "website", () => admin.takeOffline(s(f, "id")));
export const restore = async (f: FormData) => run(s(f, "id"), "website", () => admin.restore(s(f, "id"), s(f, "versionId")));

export const newPreviewLink = async (f: FormData) =>
  run(s(f, "id"), "website", async () => {
    const { tenant, token } = await admin.newPreviewLink(s(f, "id"));
    const key = tenant.domain.subdomain || tenant.id;
    await setFlash({ kind: "preview", tenantId: tenant.id, url: `${origin()}/sites/${key}?preview=${token}` });
  });

export const addLogin = async (f: FormData) =>
  run(s(f, "id"), "logins", async () => {
    const r = await admin.addLogin(s(f, "id"), s(f, "email"), (admin.OPS_ROLES as readonly string[]).includes(s(f, "role")) ? (s(f, "role") as admin.OpsRole) : "owner");
    await flashSetup(r.tenant.id, r, r.tenant.contactNumber);
  });

export const reissueLink = async (f: FormData) =>
  run(s(f, "id"), "logins", async () => {
    const r = await admin.reissueLink(s(f, "id"), s(f, "loginId"));
    const t = await (await import("@/lib/store")).store.getTenant(s(f, "id"));
    await flashSetup(s(f, "id"), r, t?.contactNumber ?? "");
  });

export const removeLogin = async (f: FormData) => run(s(f, "id"), "logins", () => admin.removeLogin(s(f, "id"), s(f, "loginId")));

export const setBookingStatus = async (f: FormData) =>
  run(s(f, "id"), "bookings", () => admin.setBookingStatus(s(f, "id"), s(f, "bookingId"), s(f, "status") as BookingStatus));
export const eraseBooking = async (f: FormData) => run(s(f, "id"), "bookings", () => admin.eraseBooking(s(f, "id"), s(f, "bookingId")));

export const startCareCheck = async (f: FormData) => run(s(f, "id"), "care", () => admin.startCareCheck(s(f, "id")));
export const saveCareCheck = async (f: FormData) =>
  run(s(f, "id"), "care", () =>
    admin.saveCareCheck(s(f, "id"), s(f, "checkId"), Object.fromEntries(admin.CARE_ITEMS.map(([k]) => [k, on(f, k)])), s(f, "notes"), s(f, "done") === "1"));

export const addReserved = async (f: FormData) => run("", "settings", () => admin.addReserved(s(f, "word")));
export const removeReserved = async (f: FormData) => run("", "settings", () => admin.removeReserved(s(f, "word")));

export async function erasePatient(f: FormData) {
  await requireOps();
  let msg = "";
  try {
    const n = await admin.erasePatient(s(f, "phone"));
    msg = `done=${n}`;
  } catch (e) {
    if (e instanceof admin.AdminError) msg = `error=${encodeURIComponent(e.message)}`;
    else throw e;
  }
  redirect(`/ops/patients?${msg}`);
}

// ---- Clinic billing (what clinics pay Radana) ----

async function billingRun(f: FormData, fn: (t: NonNullable<Awaited<ReturnType<typeof admin.loadClinic>>>) => Promise<unknown>) {
  await requireOps();
  const id = s(f, "id");
  const back = s(f, "back") === "clinic" ? `/ops/clinics/${id}?tab=billing` : "/ops/billing?x=1";
  let error = "";
  try {
    const t = await admin.loadClinic(id);
    await fn(t);
  } catch (e) {
    if (e instanceof billing.BillingError || e instanceof admin.AdminError) error = e.message;
    else throw e;
  }
  revalidatePath("/ops", "layout");
  redirect(error ? `${back}&error=${encodeURIComponent(error)}` : `${back}&ok=1`);
}

export const recordSubscriptionPayment = async (f: FormData) =>
  billingRun(f, (t) => billing.recordPayment(t, { amountInr: s(f, "amount"), months: s(f, "months"), method: s(f, "method"), ref: s(f, "ref"), note: s(f, "note") }));
export const grantFreeMonths = async (f: FormData) => billingRun(f, (t) => billing.grantFreeMonths(t, s(f, "months"), s(f, "reason")));
export const saveBillingTerms = async (f: FormData) =>
  billingRun(f, (t) => billing.setBillingTerms(t, { priceInr: s(f, "price"), setupFeePaid: on(f, "setupFeePaid"), note: s(f, "note"), paidUntil: s(f, "paidUntil") }));

// ---- Feature switches ----
export async function toggleFeature(f: FormData) {
  await requireOps();
  await setFeature(s(f, "key"), s(f, "on") === "1");
  revalidatePath("/", "layout");
  redirect("/ops/settings?x=1#features");
}

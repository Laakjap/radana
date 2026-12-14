// What a Studio login may do inside its own clinic. Every function takes the
// ClinicContext from withClinic(), so the clinic always comes from the signed
// session plus a live membership check, never from the request.
import { notInDemo } from "./demo-guard";
import { store } from "./store";
import { sanitizeSite } from "./site-ops";
import { siteChecks, blocking } from "./checks";
import { audit, loginActor, publicName } from "./tenants";
import { notifyOps } from "./notify";
import { canMoveBooking } from "./booking";
import { ownRecord, type ClinicContext } from "./auth/clinic-scope";
import { HttpError } from "./auth/errors";
import type { BookingStatus } from "./types";

/** Saving the draft clears any earlier submit (BR-26). */
export async function saveDraft(ctx: ClinicContext, input: unknown) {
  const t = ctx.tenant;
  t.site.draft = sanitizeSite(input, t.site.draft);
  if (!t.modules.voice) t.site.draft.showDantyaLine = false; // only once Dantya is live for this clinic
  t.site.lastGeneratedAt = new Date().toISOString();
  const wasPending = t.site.pendingReview;
  t.site.pendingReview = false;
  t.site.submittedAt = null;
  await store.saveTenant(t);
  await audit(t.id, loginActor(ctx.login), wasPending ? "Edited website draft (submission cleared)" : "Edited website draft");
  return t.site.draft;
}

/** Submit for review. Ops publishes; a clinic can never publish (BR-2, BR-19). */
export async function submitSite(ctx: ClinicContext) {
  await notInDemo(ctx.tenant.id, "Sending website changes for review");
  const t = ctx.tenant;
  const blockers = blocking(siteChecks(t.site.draft));
  if (blockers.length) throw new HttpError(422, `Please fix: ${blockers.map((b) => b.label).join(", ")}`);
  if (t.site.pendingReview) return;
  t.site.pendingReview = true;
  t.site.submittedAt = new Date().toISOString();
  await store.saveTenant(t);
  await audit(t.id, loginActor(ctx.login), "Submitted website changes for review");
  await notifyOps("ops_site_submitted", { clinic: publicName(t) });
}

export async function myBookings(ctx: ClinicContext) {
  return store.listBookings({ tenantId: ctx.tenant.id });
}

export async function setMyBookingStatus(ctx: ClinicContext, bookingId: string, status: BookingStatus) {
  const b = await ownRecord(ctx, () => store.getBooking(bookingId));
  if (!["new", "contacted", "booked", "closed"].includes(status)) throw new HttpError(422, "Unknown status.");
  if (!canMoveBooking(b.status, status)) throw new HttpError(422, `A request can't go from "${b.status}" to "${status}".`);
  if (b.status === status) return;
  await store.setBookingStatus(b.id, status);
  await audit(ctx.tenant.id, loginActor(ctx.login), `Booking request ${b.id}: ${b.status} → ${status}`);
}

/** The clinics a login can pick from (BR-51). Suspended ones are listed but can't be opened (BR-61). */
export async function myClinics(loginId: string) {
  const ms = await store.listMembershipsForLogin(loginId);
  const ts = await store.getTenantsByIds(ms.map((m) => m.tenantId));
  return ts
    .filter((t) => t.status === "approved" || t.status === "suspended")
    .map((t) => ({ id: t.id, name: publicName(t), suspended: t.status === "suspended" }));
}

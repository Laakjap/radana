// THE clinic wall (Layer B, docs/ARCHITECTURE.md §4).
// Every /api/studio/* route and every Studio page must go through withClinic().
// The clinic comes from the signed session, never from the request; the
// membership is re-checked on every request (never cached), so removing a
// login from a clinic cuts access on its next request (BR-54).
import { cookies } from "next/headers";
import { store } from "../store";
import { STUDIO_COOKIE, openStudio, type StudioSession } from "./session";
import { HttpError, notFound } from "./errors";
import type { Login, Membership, Tenant } from "../types";

export interface ClinicContext {
  session: StudioSession;
  login: Login;
  membership: Membership;
  tenant: Tenant;
}

/** Session + live login check, no clinic yet (used by the clinic picker). */
export async function requireStudioLogin(cookieValue = cookies().get(STUDIO_COOKIE)?.value) {
  const session = await openStudio(cookieValue);
  if (!session) throw new HttpError(401, "Please sign in.");
  const login = await store.getLogin(session.loginId);
  if (!login || login.status !== "active" || login.sessionVersion !== session.sv) throw new HttpError(401, "Please sign in again.");
  return { session, login };
}

export async function withClinic(cookieValue?: string): Promise<ClinicContext> {
  const { session, login } = await requireStudioLogin(cookieValue);
  if (!session.tenantId) throw new HttpError(409, "Choose a clinic first.");
  const membership = await store.getMembership(login.id, session.tenantId);
  if (!membership) throw notFound();
  const tenant = await store.getTenant(session.tenantId);
  if (!tenant) throw notFound();
  if (tenant.status === "suspended") throw new HttpError(403, "This clinic's account is paused. Contact Radana."); // BR-61
  if (tenant.status !== "approved") throw notFound();
  return { session, login, membership, tenant };
}

/** Loads a record by id and proves it belongs to the session's clinic; a mismatch is "not found" (BR-3, BR-53). */
export async function ownRecord<T extends { tenantId: string }>(ctx: ClinicContext, load: () => Promise<T | null>): Promise<T> {
  const rec = await load();
  if (!rec || rec.tenantId !== ctx.tenant.id) throw notFound();
  return rec;
}

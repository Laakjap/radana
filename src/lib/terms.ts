// Terms of Service accepted for each clinic: at sign-up (the onboarding email), or by the
// owner in Studio for clinics Ops added. A new terms version asks again.
import { store } from "./store";
import { HttpError } from "./auth/errors";
import { audit, loginActor, PUBLIC } from "./tenants";
import type { Tenant } from "./types";
import type { ClinicContext } from "./auth/clinic-scope";

export const TERMS_VERSION = "2026-12-10"; // matches LEGAL_UPDATED in legal.ts; change both together

export const needsTerms = (t: Pick<Tenant, "terms">) => t.terms?.version !== TERMS_VERSION || !t.terms?.acceptedAt;

/** At onboarding submit: the tick box is required. Saves on the tenant object passed in (caller saves). */
export async function acceptAtSignup(t: Tenant, accepted: unknown, now = new Date()) {
  if (accepted !== true) throw new HttpError(422, "Please accept the Terms of Service to submit.");
  t.terms = { version: TERMS_VERSION, acceptedAt: now.toISOString(), acceptedBy: t.email };
  await audit(t.id, PUBLIC, `Accepted the Terms of Service (version ${TERMS_VERSION}) at sign-up, as ${t.email}`);
}

export async function acceptInStudio(ctx: ClinicContext, now = new Date()) {
  if (ctx.membership.role !== "owner") throw new HttpError(403, "Only the clinic owner can accept the terms.");
  const t = (await store.getTenant(ctx.tenant.id))!;
  t.terms = { version: TERMS_VERSION, acceptedAt: now.toISOString(), acceptedBy: ctx.login.email };
  await store.saveTenant(t);
  await audit(t.id, loginActor(ctx.login), `Accepted the Terms of Service (version ${TERMS_VERSION})`);
}

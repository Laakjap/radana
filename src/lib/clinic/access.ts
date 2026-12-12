// Who may do what in Radana Clinic. The clinic wall (withClinic) runs first; this
// adds the role check and the plan check. Reception never sees clinical notes;
// "staff" logins edit the website only, as before.
import { withClinic, type ClinicContext } from "../auth/clinic-scope";
import { HttpError } from "../auth/errors";
import type { MembershipRole } from "../types";

export type Ability =
  | "settings" // staff logins, chairs, price list
  | "desk" // calendar, booking, check-in, requests, billing
  | "patients" // patient list and basic details
  | "clinical" // visit notes, treatment (doctor side)
  | "website"; // Studio website editor

const ABILITIES: Record<MembershipRole, Ability[]> = {
  owner: ["settings", "desk", "patients", "clinical", "website"],
  reception: ["desk", "patients"],
  doctor: ["patients", "clinical"],
  staff: ["website"],
};

export const can = (role: MembershipRole, a: Ability) => (ABILITIES[role] ?? []).includes(a);
export const usesClinic = (role: MembershipRole) => role !== "staff";
/** Owners usually treat patients too, so they appear in the doctor list. */
export const treats = (role: MembershipRole) => role === "owner" || role === "doctor";

export const ROLE_LABEL: Record<MembershipRole, string> = { owner: "Owner", reception: "Reception", doctor: "Doctor", staff: "Website only" };

/** Clinic software is switched on per clinic by Ops (the Clinic and Clinic Pro plans). */
export function requireTool(ctx: ClinicContext) {
  if (!ctx.tenant.modules.tool) throw new HttpError(403, "Radana Clinic isn't switched on for this clinic yet. Ask Radana to add it to your plan.");
}

export function requireAbility(ctx: ClinicContext, a: Ability) {
  requireTool(ctx);
  if (!can(ctx.membership.role, a)) throw new HttpError(403, "Your login doesn't have access to this. Ask the clinic owner.");
}

export async function withClinicAbility(a: Ability, cookieValue?: string) {
  const ctx = await withClinic(cookieValue);
  requireAbility(ctx, a);
  return ctx;
}

/** Where a login lands after choosing a clinic. */
export function homeFor(ctx: Pick<ClinicContext, "tenant" | "membership">) {
  const r = ctx.membership.role;
  if (!ctx.tenant.modules.tool || !usesClinic(r)) return "/studio/site";
  return r === "doctor" ? "/studio/doctor" : r === "owner" ? "/studio/owner" : "/studio/today";
}

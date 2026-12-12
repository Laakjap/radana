// Clinic pages: the clinic wall plus the role check, with redirects instead of JSON.
import { redirect } from "next/navigation";
import { clinicPage } from "../auth/page-scope";
import { can, homeFor, type Ability } from "./access";
import { myClinics } from "../studio";

export async function clinicAbilityPage(a: Ability) {
  const { ctx, error } = await clinicPage();
  if (!ctx) return { ctx: null, error: error ?? "Not available.", canSwitch: false };
  if (!ctx.tenant.modules.tool) {
    if (a === "website") return { ctx, error: null, canSwitch: false };
    return { ctx: null, error: "Radana Clinic isn't switched on for this clinic yet. Ask Radana to add it to your plan.", canSwitch: false };
  }
  if (!can(ctx.membership.role, a)) redirect(homeFor(ctx));
  const canSwitch = (await myClinics(ctx.login.id)).length > 1;
  return { ctx, error: null, canSwitch };
}

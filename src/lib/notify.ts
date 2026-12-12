import { store } from "@/lib/store";

/**
 * Email Ops (BR-11, BR-39: onboarding submitted, website changes submitted).
 * Sent by the app at the moment of the action, so each submit sends exactly one email.
 * Ops emails carry the clinic name and the action only, never patient details.
 */
export async function notifyOps(template: "ops_onboarding_submitted" | "ops_site_submitted" | "ops_lead", data: Record<string, string>) {
  const to = process.env.OPS_EMAIL;
  if (!to) return;
  try {
    await store.sendEmail(template, to, data);
  } catch (e) {
    console.error(`Ops email ${template} failed`, e); // the submit itself still succeeds
  }
}

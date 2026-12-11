// Radana plans (pricing v2, 12 Dec 2026). Prices per clinic per month, before 18% GST.
// "core" and "ai" are the earlier plans (Website and Growth); clinics on them keep working.
import type { Plan } from "./types";

export interface PlanInfo { label: string; priceInr: number | null; chairs: number; aiNotes: number; clinicSoftware: boolean; sold: boolean; blurb: string }

export const PLANS: Record<Plan, PlanInfo> = {
  website: { label: "Website", priceInr: 1199, chairs: 0, aiNotes: 0, clinicSoftware: false, sold: true, blurb: "Clinic website, booking requests, Studio, SEO setup" },
  clinic: { label: "Clinic", priceInr: 3499, chairs: 3, aiNotes: 200, clinicSoftware: true, sold: true, blurb: "Website + reception, doctor and owner logins, up to 3 chairs" },
  clinic_pro: { label: "Clinic Pro", priceInr: 7999, chairs: Infinity, aiNotes: 600, clinicSoftware: true, sold: true, blurb: "Clinic with no chair limit, 600 AI notes, monthly SEO report, own domain" },
  core: { label: "Website (earlier plan)", priceInr: null, chairs: 3, aiNotes: 200, clinicSoftware: false, sold: false, blurb: "" },
  ai: { label: "Growth (earlier plan)", priceInr: null, chairs: Infinity, aiNotes: 600, clinicSoftware: false, sold: false, blurb: "" },
};
export const SOLD_PLANS = (Object.keys(PLANS) as Plan[]).filter((p) => PLANS[p].sold);
export const isPlan = (v: unknown): v is Plan => typeof v === "string" && v in PLANS;
export const planLabel = (p: Plan) => PLANS[p]?.label ?? p;
export const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

export const AI_RECEPTIONIST = { priceInr: 7999, minutes: 300, extraPerMinute: 18 };
export const CUSTOM_WEBSITE_INR = 15000;
export const SETUP_FEE_INR = 4999;

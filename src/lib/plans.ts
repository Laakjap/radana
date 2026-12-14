// Radana plans (pricing v3, 14 Dec 2026). Prices per clinic per month, before 18% GST.
// Plan keys stay as stored in the database: website = Basic, clinic = Pro, clinic_pro = Advanced.
// "core" and "ai" are the earlier plans (Website and Growth); clinics on them keep working.
import type { Plan } from "./types";

export interface PlanInfo { label: string; priceInr: number | null; chairs: number; aiNotes: number; voiceMinutes: number; clinicSoftware: boolean; sold: boolean; blurb: string }

export const PLANS: Record<Plan, PlanInfo> = {
  website: { label: "Basic", priceInr: 2999, chairs: 0, aiNotes: 0, voiceMinutes: 0, clinicSoftware: false, sold: true, blurb: "Clinic website, WhatsApp and website bookings, Google set-up" },
  clinic: { label: "Pro", priceInr: 5999, chairs: 3, aiNotes: 0, voiceMinutes: 0, clinicSoftware: true, sold: true, blurb: "Basic + reception, doctor and owner logins, up to 3 chairs, e-bills" },
  clinic_pro: { label: "Advanced", priceInr: 9999, chairs: Infinity, aiNotes: 150, voiceMinutes: 200, clinicSoftware: true, sold: true, blurb: "Pro + AI visit notes, AI receptionist, no chair limit" },
  core: { label: "Website (earlier plan)", priceInr: null, chairs: 3, aiNotes: 200, voiceMinutes: 0, clinicSoftware: false, sold: false, blurb: "" },
  ai: { label: "Growth (earlier plan)", priceInr: null, chairs: Infinity, aiNotes: 600, voiceMinutes: 0, clinicSoftware: false, sold: false, blurb: "" },
};
export const SOLD_PLANS = (Object.keys(PLANS) as Plan[]).filter((p) => PLANS[p].sold);
export const isPlan = (v: unknown): v is Plan => typeof v === "string" && v in PLANS;
export const planLabel = (p: Plan) => PLANS[p]?.label ?? p;
export const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

/** The AI receptionist comes with Advanced: minutes included, then a per-minute price. */
export const AI_RECEPTIONIST = { minutes: 200, extraPerMinute: 12 };
export const AI_NOTE_EXTRA_INR = 10;
export const CUSTOM_WEBSITE_INR = 15000;
export const SETUP_FEE_INR = 4999;

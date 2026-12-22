// On/off switches for new features, flipped in Ops → Settings with no redeploy.
// Each new feature checks its switch; turning one off puts back the earlier behaviour
// at once. Stored in system_state (no SQL). If the switches can't be read (database
// down, build time), each feature falls back to its default.
import { store } from "./store";
import { audit, OPS } from "./tenants";

export const FEATURES = {
  home_v5: { label: "New homepage (\"Every enquiry answered…\")", off: "The previous homepage comes back.", default: true },
  prescriptions: { label: "Prescriptions for doctors", off: "The Prescription section and its print page are hidden. Prescriptions already written stay saved.", default: true },
  patient_import: { label: "Patient import (CSV / Excel)", off: "The Import button is hidden for clinics.", default: true },
  print_bill: { label: "Printable bill", off: "The Print button on bills is hidden.", default: true },
  funnel: { label: "Enquiry funnel for owners", off: "The Enquiries screen is hidden from owners.", default: true },
  dantya_demo: { label: "Talk to Dantya (AI receptionist demo)", off: "The demo page and its link are hidden. Bookings it made stay on the demo calendar.", default: true },
} as const;
export type FeatureKey = keyof typeof FEATURES;
export const FEATURES_KEY = "features";

export async function getFeatures(): Promise<Record<FeatureKey, boolean>> {
  const defaults = Object.fromEntries(Object.entries(FEATURES).map(([k, v]) => [k, v.default])) as Record<FeatureKey, boolean>;
  try {
    const saved = (await store.getState<Partial<Record<FeatureKey, boolean>>>(FEATURES_KEY)) ?? {};
    for (const k of Object.keys(defaults) as FeatureKey[]) if (typeof saved[k] === "boolean") defaults[k] = saved[k]!;
  } catch (e) {
    console.error("Feature switches unreadable, using defaults", e);
  }
  return defaults;
}

export async function featureOn(key: FeatureKey) {
  return (await getFeatures())[key];
}

export async function setFeature(key: string, on: boolean) {
  if (!(key in FEATURES)) throw new Error("Unknown feature.");
  const saved = (await store.getState<Record<string, boolean>>(FEATURES_KEY)) ?? {};
  saved[key] = on;
  await store.setState(FEATURES_KEY, saved);
  await audit(null, OPS, `Feature switch: ${FEATURES[key as FeatureKey].label} turned ${on ? "on" : "off"}`);
}

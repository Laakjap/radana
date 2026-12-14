// Is this the shared demo clinic? Kept apart from demo-mode.ts so clinic modules can import it
// without an import cycle.
import { store } from "./store";
import { HttpError } from "./auth/errors";

export const DEMO_STATE_KEY = "demo_clinic";

export async function isDemoTenant(tenantId: string) {
  const s = await store.getState<{ tenantId: string }>(DEMO_STATE_KEY);
  return !!s && s.tenantId === tenantId;
}

/** Things that would email real people, change who can sign in, or reach Radana's reviewers stay off in the demo. */
export async function notInDemo(tenantId: string, what: string) {
  if (await isDemoTenant(tenantId)) throw new HttpError(403, `${what} is turned off in the demo clinic.`);
}

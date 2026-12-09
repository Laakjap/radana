// Every test gets a fresh in-memory store with the same unique keys and rules as the AALY schema.
import { beforeEach, vi } from "vitest";
import { setStore, store } from "@/lib/store";
import { memoryStore } from "@/lib/store/memory";
import * as admin from "@/lib/admin";
import { setPasswordWithLink } from "@/lib/auth/studio";
import { sealStudio } from "@/lib/auth/session";
import type { Tenant } from "@/lib/types";

vi.mock("next/cache", () => ({ revalidateTag: () => {}, revalidatePath: () => {}, unstable_cache: (fn: () => unknown) => fn }));
vi.mock("next/headers", () => ({ cookies: () => ({ get: () => undefined, set: () => {} }), headers: () => new Map() }));

export function freshStore() {
  beforeEach(() => {
    setStore(memoryStore({ persist: false }));
  });
}

let n = 0;
/** An approved clinic with an owner login whose password is set. */
export async function approvedClinic(name: string, opts: { email?: string; password?: string } = {}) {
  n++;
  const email = opts.email ?? `owner${n}@${name.toLowerCase().replace(/\W/g, "")}.in`;
  const t = await admin.createClinic({
    brandName: name,
    registeredName: `${name} Pvt Ltd`,
    contactNumber: `98450${String(10000 + n).slice(-5)}`,
    email,
    location: "HSR Layout, Bengaluru",
    mapsLink: "https://maps.app.goo.gl/abc123",
  });
  const r = await admin.approveClinic(t.id, "");
  if (r.token) await setPasswordWithLink(r.token, opts.password ?? "correct horse battery");
  return { tenant: (await store.getTenant(t.id))!, login: (await store.getLoginByEmail(email))!, setupToken: r.token };
}

/** Fills the draft so it passes every publish check, then publishes it. */
export async function publishable(t: Tenant) {
  const fresh = (await store.getTenant(t.id))!;
  Object.assign(fresh.site.draft, {
    displayName: fresh.brandName,
    tagline: "Family dentistry",
    phone: "9845012345",
    address: "12 27th Main",
    area: "HSR Layout",
    doctors: [{ id: "d1", name: "Dr. Rao", qualifications: "BDS", regNo: "KA-123", bio: "", photoUrl: "", videoUrl: "", role: "specialist" }],
    stories: [],
    bookingMode: "slots",
  });
  await store.saveTenant(fresh);
  await admin.publish(fresh.id);
  return (await store.getTenant(t.id))!;
}

export async function cookieFor(loginId: string, tenantId: string | null, opts: { iat?: number; sv?: number } = {}) {
  const login = await store.getLogin(loginId);
  return sealStudio({ loginId, sv: opts.sv ?? login!.sessionVersion, tenantId, iat: opts.iat ?? Date.now() });
}

export const bookingBody = (over: Record<string, unknown> = {}) => ({ name: "Asha", phone: "98450 12345", need: "Check-up", preferredTime: "Tomorrow 6pm", consent: true, ...over });

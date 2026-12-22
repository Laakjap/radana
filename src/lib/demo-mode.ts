// Live demo mode (radana.in/demo). One shared demo clinic with sample patients, entered as Owner,
// Reception or Doctor without a password. Its logins belong to the demo clinic only, have no password
// and get no emails, so the demo can never reach a real clinic's data. Today's appointments are
// created on the first visit of each day, so the calendar is never empty.
import { store } from "./store";
import { createClinic } from "./admin";
import { audit, SYSTEM } from "./tenants";
import { TERMS_VERSION } from "./terms";
import type { ClinicContext } from "./auth/clinic-scope";
import type { Login, MembershipRole, Tenant } from "./types";
import { addStarterList } from "./clinic/settings";
import { book, setStatus } from "./clinic/desk";
import { istParts } from "./clinic/time";

import { DEMO_STATE_KEY } from "./demo-guard";
export { DEMO_STATE_KEY, isDemoTenant } from "./demo-guard";
export const DEMO_ROLES = ["owner", "reception", "doctor"] as const;
export type DemoRole = (typeof DEMO_ROLES)[number];
export const DEMO_ENTERS_PER_HOUR = 40;

const PEOPLE: Record<DemoRole, { email: string; name: string }> = {
  owner: { email: "demo-owner@demo.radana.in", name: "Dr. Meera Rao (owner)" },
  reception: { email: "demo-desk@demo.radana.in", name: "Asha (reception)" },
  doctor: { email: "demo-doctor@demo.radana.in", name: "Dr. Arjun Shetty" },
};

/** Typical Bengaluru prices, so every item on the demo price list has one. */
const PRICES: Record<string, number> = {
  Consultation: 300, "Review visit": 200, "IOPA X-ray": 200, OPG: 600, CBCT: 3500,
  "Scaling and polishing": 1200, "Deep cleaning (per quadrant)": 1500, "Composite filling": 1500, "GIC filling": 900,
  "RCT · anterior": 4000, "RCT · premolar": 5000, "RCT · molar": 6500, "PFM crown": 5500, "Zirconia crown": 9500,
  "Simple extraction": 1200, "Surgical extraction": 3500, "Wisdom tooth removal": 5000, Implant: 30000,
  "Complete denture": 18000, "Metal braces": 35000, "Clear aligners": 120000, "Teeth whitening": 6000,
};

const PATIENTS = [
  { name: "Asha Rao", phone: "9845011001", gender: "female", age: 34 },
  { name: "Vikram Shetty", phone: "9845011002", gender: "male", age: 45 },
  { name: "Meera Kulkarni", phone: "9845011003", gender: "female", age: 29 },
  { name: "Rahul Patil", phone: "9845011004", gender: "male", age: 38, medicalAlerts: "Diabetic" },
  { name: "Lakshmi Nair", phone: "9845011005", gender: "female", age: 61 },
  { name: "Arjun Menon", phone: "9845011006", gender: "male", age: 52 },
];

interface DemoState { tenantId: string; logins: Record<DemoRole, string>; seededDay: string }

async function ctxFor(t: Tenant, login: Login): Promise<ClinicContext> {
  const membership = (await store.getMembership(login.id, t.id))!;
  return { session: { loginId: login.id, sv: login.sessionVersion, tenantId: t.id, iat: Date.now() }, login, membership, tenant: t };
}

async function ensureLogin(t: Tenant, role: DemoRole) {
  const p = PEOPLE[role];
  let login = await store.getLoginByEmail(p.email);
  if (!login) login = await store.createLogin({ email: p.email, name: p.name, passwordHash: "", status: "active", failedAttempts: 0, lockedUntil: null, sessionVersion: 1, lastSignInAt: null });
  const want: MembershipRole = role;
  const m = await store.getMembership(login.id, t.id);
  if (!m) await store.addMembership({ loginId: login.id, tenantId: t.id, role: want });
  return login;
}

/** Creates the demo clinic once, then makes sure today has a realistic calendar. */
export async function ensureDemo(now = new Date()) {
  let s = await store.getState<DemoState>(DEMO_STATE_KEY);
  let t = s ? await store.getTenant(s.tenantId) : null;
  if (!t) {
    const created = await createClinic({ brandName: "Smile Care (demo)", registeredName: "Radana demo clinic", contactNumber: "9845000000", email: PEOPLE.owner.email, location: "HSR Layout, Bengaluru", mapsLink: "https://maps.app.goo.gl/demo" });
    t = created;
    t.status = "approved";
    t.plan = "clinic_pro";
    t.modules = { website: true, tool: true, voice: false };
    t.terms = { version: TERMS_VERSION, acceptedAt: now.toISOString(), acceptedBy: PEOPLE.owner.email };
    t.site.draft.displayName = "Smile Care";
    await store.saveTenant(t);
    s = { tenantId: t.id, logins: { owner: "", reception: "", doctor: "" }, seededDay: "" };
  }
  const logins = {} as Record<DemoRole, Login>;
  for (const r of DEMO_ROLES) logins[r] = await ensureLogin(t, r);
  s = { ...s!, tenantId: t.id, logins: { owner: logins.owner.id, reception: logins.reception.id, doctor: logins.doctor.id } };

  const owner = await ctxFor(t, logins.owner);
  // Chairs and prices once.
  if (!(await store.clinic.listChairs(t.id)).length) {
    const names = ["Chair 1", "Chair 2", "Hygiene"];
    for (let i = 0; i < names.length; i++) await store.clinic.addChair({ tenantId: t.id, name: names.at(i)!, active: true, position: i + 1 });
  }
  if (!(await store.clinic.listPriceItems(t.id)).length) await addStarterList(owner);
  // Fill any item still at ₹0 (also fixes demo clinics made before every item had a price).
  for (const p of await store.clinic.listPriceItems(t.id)) {
    const price = PRICES[p.name];
    if (price && !p.pricePaise) await store.clinic.updatePriceItem(p.id, { pricePaise: price * 100 });
  }

  const today = istParts(now.toISOString()).date;
  if (s.seededDay !== today) {
    const desk = await ctxFor(t, logins.reception);
    const chairs = (await store.clinic.listChairs(t.id)).filter((c) => c.active);
    const existing = await store.clinic.searchPatients(t.id, "");
    const plan: [string, number, string, string][] = [
      ["09:30", 0, "Scaling", "booked"], ["10:00", 1, "Tooth pain", "checked_in"], ["11:00", 0, "RCT session 2", "booked"],
      ["11:30", 2, "Check-up", "booked"], ["12:30", 1, "Implant consult", "booked"], ["16:00", 0, "Crown fitting", "booked"],
    ];
    for (let i = 0; i < plan.length; i++) {
      const [time, chairIx, reason, status] = plan.at(i)!;
      const person = PATIENTS.at(i)!;
      const known = existing.find((p) => p.phone.endsWith(person.phone));
      try {
        const a = await book(desk, {
          date: today, time, minutes: 30, chairId: chairs.at(chairIx)?.id, doctorLoginId: logins.doctor.id, reason,
          ...(known ? { patientId: known.id } : { patient: person }),
        });
        if (status === "checked_in") await setStatus(desk, a.id, "checked_in", now);
      } catch { /* a slot already taken today: skip it */ }
    }
    await store.addBooking({ tenantId: t.id, name: "Deepa Iyer", phone: "+919845011007", need: "Cleaning", preferredTime: "Tomorrow morning", message: "", mode: "slots", consent: true, source: "website", status: "new" });
    s.seededDay = today;
    await audit(t.id, SYSTEM, "Demo clinic refreshed for today");
  }
  await store.setState(DEMO_STATE_KEY, s);
  return { tenant: t, logins };
}

/** The demo clinic's reception desk, for the AI receptionist demo. Never returns a real clinic. */
export async function demoDesk(now = new Date()): Promise<ClinicContext> {
  const s = await store.getState<DemoState>(DEMO_STATE_KEY);
  if (s?.seededDay === istParts(now.toISOString()).date) {
    const [tenant, login] = await Promise.all([store.getTenant(s.tenantId), store.getLogin(s.logins.reception)]);
    if (tenant && login) return ctxFor(tenant, login);
  }
  const d = await ensureDemo(now);
  return ctxFor(d.tenant, d.logins.reception);
}

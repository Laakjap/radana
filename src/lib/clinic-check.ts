// Ops System check, part 2: for every live clinic, run exactly what each Studio page
// loads (read-only, as that clinic's owner) and report what fails. This catches a
// problem with one clinic's own data that the database-wide checks can't see.
// Error text only: no patient names or phones are ever put in a result.
import { store } from "./store";
import type { ClinicContext } from "./auth/clinic-scope";
import type { Check } from "./health-schema";
import { ownerSummary } from "./clinic/owner";
import { dayView, openRequests } from "./clinic/desk";
import { handoffs } from "./clinic/visits";
import { searchPatients } from "./clinic/patients";
import { listStaff } from "./clinic/staff";
import { listChairs, listPrices } from "./clinic/settings";
import { moneyDay } from "./clinic/billing";
import { myClinics } from "./studio";

const LOADERS: [string, (ctx: ClinicContext) => Promise<unknown>][] = [
  ["Owner overview", (c) => ownerSummary(c, "today")],
  ["Owner overview (month)", (c) => ownerSummary(c, "month")],
  ["Today calendar", (c) => dayView(c)],
  ["Booking requests", (c) => openRequests(c)],
  ["From doctors", (c) => handoffs(c)],
  ["Patients", (c) => searchPatients(c, "")],
  ["Bills and dues", (c) => moneyDay(c)],
  ["Team", (c) => listStaff(c)],
  ["Chairs", (c) => listChairs(c)],
  ["Price list", (c) => listPrices(c)],
];

function msg(e: unknown) {
  const m = e instanceof Error ? e.message : String(e);
  return m.replace(/\s+/g, " ").slice(0, 160);
}

export async function clinicPageChecks(): Promise<Check[]> {
  const out: Check[] = [];
  const clinics = await store.listTenants({ status: "approved" });
  for (const tenant of clinics) {
    const t0 = Date.now();
    const members = await store.listMembershipsForTenant(tenant.id);
    const owner = members.find((m) => m.role === "owner");
    const login = owner ? await store.getLogin(owner.loginId) : null;
    if (!owner || !login) {
      out.push({ name: `Clinic: ${tenant.brandName || tenant.registeredName}`, ok: false, required: false, detail: "No owner login yet: nobody can open Studio" });
      continue;
    }
    if (!tenant.modules?.tool) {
      out.push({ name: `Clinic: ${tenant.brandName || tenant.registeredName}`, ok: true, required: false, detail: "Website only (Radana Clinic not switched on)" });
      continue;
    }
    const ctx: ClinicContext = { session: { loginId: login.id, sv: login.sessionVersion, tenantId: tenant.id, iat: Date.now() }, login, membership: owner, tenant };
    const failed: string[] = [];
    let slow = { name: "", ms: 0 };
    try { await myClinics(login.id); } catch (e) { failed.push(`Clinic picker: ${msg(e)}`); }
    for (const [name, run] of LOADERS) {
      const s = Date.now();
      try { await run(ctx); } catch (e) { failed.push(`${name}: ${msg(e)}`); }
      const ms = Date.now() - s;
      if (ms > slow.ms) slow = { name, ms };
    }
    const total = Date.now() - t0;
    const tooSlow = slow.ms > 3000;
    out.push({
      name: `Clinic: ${tenant.brandName || tenant.registeredName}`,
      ok: !failed.length && !tooSlow,
      required: true,
      detail: failed.length ? failed.join(" · ") : `All Studio pages load · slowest ${slow.name} ${slow.ms} ms${tooSlow ? " (too slow)" : ""} · ${total} ms`,
    });
  }
  if (!clinics.length) out.push({ name: "Clinic pages", ok: true, required: false, detail: "No live clinics yet" });
  return out;
}

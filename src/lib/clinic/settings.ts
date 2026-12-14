// Owner settings: chairs and the treatment price list.
import { store } from "../store";
import { HttpError } from "../auth/errors";
import { audit, loginActor } from "../tenants";
import type { ClinicContext } from "../auth/clinic-scope";
import { requireAbility, requireTool } from "./access";
import type { PriceItem } from "./types";
import { PLANS } from "../plans";

const bad = (m: string): never => { throw new HttpError(422, m); };
const clean = (v: unknown, n: number) => String(v ?? "").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim().slice(0, n);

/** Chairs allowed by the plan. Pro: 3. Advanced: no limit. (Pricing v3: docs/CLINIC-V1-PLAN.md) */
export const chairLimit = (t: ClinicContext["tenant"]) => { const c = PLANS[t.plan]?.chairs ?? 3; return c > 0 ? c : 3; };

export async function listChairs(ctx: ClinicContext) {
  requireTool(ctx);
  return store.clinic.listChairs(ctx.tenant.id);
}

export async function addChair(ctx: ClinicContext, nameIn: unknown) {
  requireAbility(ctx, "settings");
  const name = clean(nameIn, 40);
  if (!name) bad("Name the chair, for example Chair 1.");
  const chairs = await store.clinic.listChairs(ctx.tenant.id);
  if (chairs.filter((c) => c.active).length >= chairLimit(ctx.tenant)) bad(`Your plan includes ${chairLimit(ctx.tenant)} chairs. Advanced has no chair limit: ask Radana to move you.`);
  if (chairs.some((c) => c.name.toLowerCase() === name.toLowerCase())) bad("There's already a chair with that name.");
  const c = await store.clinic.addChair({ tenantId: ctx.tenant.id, name, position: chairs.length, active: true });
  await audit(ctx.tenant.id, loginActor(ctx.login), `Added ${name}`);
  return c;
}

export async function updateChair(ctx: ClinicContext, id: string, input: { name?: unknown; active?: unknown }) {
  requireAbility(ctx, "settings");
  const c = (await store.clinic.listChairs(ctx.tenant.id)).find((x) => x.id === id);
  if (!c) throw new HttpError(404, "Not found.");
  const patch: { name?: string; active?: boolean } = {};
  if (input.name !== undefined) { patch.name = clean(input.name, 40); if (!patch.name) bad("Name the chair."); }
  if (input.active !== undefined) patch.active = input.active === true;
  if (patch.active && !c.active) {
    const active = (await store.clinic.listChairs(ctx.tenant.id)).filter((x) => x.active).length;
    if (active >= chairLimit(ctx.tenant)) bad(`Your plan includes ${chairLimit(ctx.tenant)} chairs.`);
  }
  const r = await store.clinic.updateChair(id, patch);
  await audit(ctx.tenant.id, loginActor(ctx.login), `Updated ${r.name}`);
  return r;
}

/** "1,200" / "1200.50" / "₹ 800" -> paise. */
export function rupeesToPaise(v: unknown): number | null {
  const s = String(v ?? "").replace(/[₹,\s]/g, "");
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(s)) return null;
  return Math.round(Number(s) * 100);
}
export const formatRupees = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: paise % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;

export async function listPrices(ctx: ClinicContext) {
  requireTool(ctx);
  return store.clinic.listPriceItems(ctx.tenant.id);
}

function priceInput(input: Record<string, unknown>) {
  const name = clean(input.name, 80);
  const category = clean(input.category, 40);
  const pricePaise = rupeesToPaise(input.price);
  const taxPct = input.taxPct === undefined || input.taxPct === "" ? 0 : Number(input.taxPct);
  if (!name) bad("Enter the treatment name.");
  if (pricePaise === null) bad("Enter the price in rupees, for example 1500.");
  if (!Number.isFinite(taxPct) || taxPct < 0 || taxPct > 28) bad("Tax must be between 0 and 28%.");
  return { name, category, pricePaise: pricePaise!, taxPct };
}

export async function addPrice(ctx: ClinicContext, input: Record<string, unknown>) {
  requireAbility(ctx, "settings");
  const p = priceInput(input);
  const r = await store.clinic.addPriceItem({ tenantId: ctx.tenant.id, ...p, active: true });
  await audit(ctx.tenant.id, loginActor(ctx.login), `Added ${p.name} to the price list`);
  return r;
}

export async function updatePrice(ctx: ClinicContext, id: string, input: Record<string, unknown>) {
  requireAbility(ctx, "settings");
  const cur = (await store.clinic.listPriceItems(ctx.tenant.id)).find((x) => x.id === id);
  if (!cur) throw new HttpError(404, "Not found.");
  const patch: Partial<PriceItem> = input.active !== undefined && Object.keys(input).length === 1 ? { active: input.active === true } : { ...priceInput(input) };
  const r = await store.clinic.updatePriceItem(id, patch);
  await audit(ctx.tenant.id, loginActor(ctx.login), `Updated ${r.name} on the price list`);
  return r;
}

/** Common Indian dental treatments, without prices: the owner fills in their own. */
export const STARTER_LIST: [string, string][] = [
  ["Consultation", "Consult"], ["Review visit", "Consult"],
  ["IOPA X-ray", "Investigation"], ["OPG", "Investigation"], ["CBCT", "Investigation"],
  ["Scaling and polishing", "Hygiene"], ["Deep cleaning (per quadrant)", "Hygiene"],
  ["Composite filling", "Restorative"], ["GIC filling", "Restorative"],
  ["RCT · anterior", "Endodontics"], ["RCT · premolar", "Endodontics"], ["RCT · molar", "Endodontics"],
  ["PFM crown", "Crowns"], ["Zirconia crown", "Crowns"],
  ["Simple extraction", "Oral surgery"], ["Surgical extraction", "Oral surgery"], ["Wisdom tooth removal", "Oral surgery"],
  ["Implant", "Implants"], ["Complete denture", "Prosthodontics"],
  ["Metal braces", "Orthodontics"], ["Clear aligners", "Orthodontics"],
  ["Teeth whitening", "Cosmetic"],
];

export async function addStarterList(ctx: ClinicContext) {
  requireAbility(ctx, "settings");
  const have = new Set((await store.clinic.listPriceItems(ctx.tenant.id)).map((p) => p.name.toLowerCase()));
  let n = 0;
  for (const [name, category] of STARTER_LIST) {
    if (have.has(name.toLowerCase())) continue;
    await store.clinic.addPriceItem({ tenantId: ctx.tenant.id, name, category, pricePaise: 0, taxPct: category === "Cosmetic" ? 18 : 0, active: true });
    n++;
  }
  await audit(ctx.tenant.id, loginActor(ctx.login), `Added ${n} common treatments to the price list`);
  return n;
}

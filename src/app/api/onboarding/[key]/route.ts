import { NextResponse } from "next/server";
import { store } from "@/lib/store";
import { onboardingView } from "@/lib/public";
import { seedSiteFromOnboarding } from "@/lib/tenants";
import { freeSubdomain } from "@/lib/subdomains";
import { tenantFromOnboardingKey } from "@/lib/onboarding";
import { normEmail } from "@/lib/auth/studio";
import type { Plan, TemplateId } from "@/lib/types";
import { TEMPLATES } from "@/lib/site-defaults";
import { isPlan, PLANS } from "@/lib/plans";

const EDITABLE = ["registeredName", "brandName", "contactNumber", "email", "logoUrl", "location", "mapsLink"] as const;
const notFound = () => NextResponse.json({ error: "This sign-up link isn't valid any more." }, { status: 404 });

export async function GET(_: Request, { params }: { params: { key: string } }) {
  const t = await tenantFromOnboardingKey(params.key);
  return t ? NextResponse.json(onboardingView(t)) : notFound();
}

export async function PATCH(req: Request, { params }: { params: { key: string } }) {
  const t = await tenantFromOnboardingKey(params.key);
  if (!t) return notFound();
  if (!["draft", "changes_requested"].includes(t.status)) {
    return NextResponse.json({ error: "This clinic is already submitted." }, { status: 409 });
  }
  const body = await req.json().catch(() => ({}));
  for (const k of EDITABLE) if (typeof body[k] === "string") t[k] = body[k].replace(/<[^>]*>/g, "").trim().slice(0, 300);
  t.email = normEmail(t.email);
  if (t.logoUrl && !/^https:\/\//i.test(t.logoUrl)) t.logoUrl = ""; // https images only
  if (isPlan(body.plan) && PLANS[body.plan as Plan].sold) t.plan = body.plan as Plan;
  if (typeof body.dantyaInterest === "boolean") t.dantyaInterest = body.dantyaInterest;
  if (["classic", "modern", "warm"].includes(body.template) && body.template !== t.site.draft.template) {
    t.site.draft.template = body.template as TemplateId;
    t.site.draft.brandColor = TEMPLATES.find((x) => x.id === body.template)!.defaultColor;
  }
  seedSiteFromOnboarding(t);
  if (!t.domain.subdomain && (t.brandName || t.registeredName)) {
    t.domain.subdomain = await freeSubdomain(t.brandName || t.registeredName, t.area, t.id);
  }
  await store.saveTenant(t);
  return NextResponse.json(onboardingView(t));
}

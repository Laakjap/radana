import { NextResponse } from "next/server";
import { store } from "@/lib/store";
import { onboardingView } from "@/lib/public";
import { seedSiteFromOnboarding, uniqueSlug } from "@/lib/tenants";
import type { TemplateId } from "@/lib/types";
import { TEMPLATES } from "@/lib/site-defaults";

const EDITABLE = ["registeredName", "brandName", "contactNumber", "email", "logoUrl", "location", "mapsLink"] as const;

export async function GET(_: Request, { params }: { params: { id: string } }) {
  const t = await store.getTenant(params.id);
  if (!t) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json(onboardingView(t));
}

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const t = await store.getTenant(params.id);
  if (!t) return NextResponse.json({ error: "not found" }, { status: 404 });
  if (!["draft", "changes_requested"].includes(t.status)) {
    return NextResponse.json({ error: "This clinic is already submitted." }, { status: 409 });
  }
  const body = await req.json().catch(() => ({}));
  for (const k of EDITABLE) if (typeof body[k] === "string") t[k] = body[k].trim().slice(0, 300);
  if (body.plan === "core" || body.plan === "ai") t.plan = body.plan;
  if (["classic", "modern", "warm"].includes(body.template) && body.template !== t.site.draft.template) {
    t.site.draft.template = body.template as TemplateId;
    t.site.draft.brandColor = TEMPLATES.find((x) => x.id === body.template)!.defaultColor;
  }
  if (!t.domain.subdomain && (t.brandName || t.registeredName)) {
    t.domain.subdomain = await uniqueSlug(t.brandName || t.registeredName, t.id);
  }
  seedSiteFromOnboarding(t);
  await store.saveTenant(t);
  return NextResponse.json(onboardingView(t));
}

import { NextResponse } from "next/server";
import { isPlan, PLANS } from "@/lib/plans";
import type { Plan } from "@/lib/types";
import { store } from "@/lib/store";
import { newTenant, audit, PUBLIC } from "@/lib/tenants";
import { visitorHash } from "@/lib/auth/crypto";
import { ONBOARDING_STARTS_PER_DAY } from "@/lib/onboarding";

export async function POST(req: Request) {
  const ip = req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const visitor = visitorHash(ip);
  if ((await store.hit(`onb:${visitor}:${new Date().toISOString().slice(0, 10)}`)) > ONBOARDING_STARTS_PER_DAY) {
    return NextResponse.json({ error: "Too many new sign-ups from here today." }, { status: 429 });
  }
  const body = await req.json().catch(() => ({}));
  const { tenant, onboardingKey } = newTenant({ plan: isPlan(body.plan) && PLANS[body.plan as Plan].sold ? (body.plan as Plan) : "clinic", source: "onboarding" });
  const t = await store.createTenant(tenant);
  await audit(t.id, PUBLIC, `Started onboarding (${t.plan} plan)`);
  return NextResponse.json({ key: onboardingKey });
}

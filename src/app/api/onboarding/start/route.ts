import { NextResponse } from "next/server";
import { store } from "@/lib/store";
import { newTenant, audit } from "@/lib/tenants";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const t = newTenant({ plan: body.plan === "ai" ? "ai" : "core" });
  await store.saveTenant(t);
  await audit(t.id, "clinic", `Started onboarding (${t.plan} plan)`);
  return NextResponse.json({ id: t.id });
}

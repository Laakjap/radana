import { NextResponse } from "next/server";
import { store } from "@/lib/store";
import { audit, PUBLIC, publicName } from "@/lib/tenants";
import { onboardingChecks, blocking } from "@/lib/checks";
import { onboardingView } from "@/lib/public";
import { tenantFromOnboardingKey } from "@/lib/onboarding";
import { notifyOps } from "@/lib/notify";
import { acceptAtSignup } from "@/lib/terms";

export async function POST(req: Request, { params }: { params: { key: string } }) {
  const t = await tenantFromOnboardingKey(params.key);
  if (!t) return NextResponse.json({ error: "This sign-up link isn't valid any more." }, { status: 404 });
  if (!["draft", "changes_requested"].includes(t.status)) return NextResponse.json(onboardingView(t));
  const blockers = blocking(onboardingChecks(t));
  if (blockers.length) {
    return NextResponse.json({ error: `Please fix: ${blockers.map((b) => b.label).join(", ")}` }, { status: 422 });
  }
  const body = await req.json().catch(() => ({}));
  try {
    await acceptAtSignup(t, body.acceptTerms);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 422 });
  }
  t.status = "pending_review";
  t.submittedAt = new Date().toISOString();
  await store.saveTenant(t);
  await audit(t.id, PUBLIC, "Submitted onboarding for review");
  await notifyOps("ops_onboarding_submitted", { clinic: publicName(t) });
  return NextResponse.json(onboardingView(t));
}

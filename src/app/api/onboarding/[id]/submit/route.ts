import { NextResponse } from "next/server";
import { store } from "@/lib/store";
import { audit } from "@/lib/tenants";
import { onboardingChecks, blocking } from "@/lib/checks";
import { onboardingView } from "@/lib/public";

export async function POST(_: Request, { params }: { params: { id: string } }) {
  const t = await store.getTenant(params.id);
  if (!t) return NextResponse.json({ error: "not found" }, { status: 404 });
  const blockers = blocking(onboardingChecks(t));
  if (blockers.length) {
    return NextResponse.json({ error: `Please fix: ${blockers.map((b) => b.label).join(", ")}` }, { status: 422 });
  }
  t.status = "pending_review";
  t.submittedAt = new Date().toISOString();
  await store.saveTenant(t);
  await audit(t.id, "clinic", "Submitted for review");
  return NextResponse.json(onboardingView(t));
}

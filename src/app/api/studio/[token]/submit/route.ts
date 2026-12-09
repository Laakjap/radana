import { NextResponse } from "next/server";
import { store } from "@/lib/store";
import { audit } from "@/lib/tenants";
import { siteChecks, blocking } from "@/lib/checks";

export async function POST(_: Request, { params }: { params: { token: string } }) {
  const t = await store.getTenantByStudioToken(params.token);
  if (!t || t.status !== "approved") return NextResponse.json({ error: "This Studio link isn't active." }, { status: 404 });
  const blockers = blocking(siteChecks(t.site.draft));
  if (blockers.length) return NextResponse.json({ error: `Please fix: ${blockers.map((b) => b.label).join(", ")}` }, { status: 422 });
  t.site.pendingReview = true;
  await store.saveTenant(t);
  await audit(t.id, "clinic", "Submitted website for review");
  return NextResponse.json({ ok: true });
}

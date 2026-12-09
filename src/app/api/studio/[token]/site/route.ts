import { NextResponse } from "next/server";
import { store } from "@/lib/store";
import { sanitizeSite } from "@/lib/site-ops";
import { audit } from "@/lib/tenants";

export async function PATCH(req: Request, { params }: { params: { token: string } }) {
  const t = await store.getTenantByStudioToken(params.token);
  if (!t || t.status !== "approved") return NextResponse.json({ error: "This Studio link isn't active." }, { status: 404 });
  t.site.draft = sanitizeSite(await req.json().catch(() => ({})), t.site.draft);
  t.site.lastGeneratedAt = new Date().toISOString();
  t.site.pendingReview = false; // edited after submitting: needs a fresh submit
  await store.saveTenant(t);
  await audit(t.id, "clinic", "Edited website draft in Studio");
  return NextResponse.json({ draft: t.site.draft });
}

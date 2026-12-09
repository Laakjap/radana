import { NextResponse } from "next/server";
import { store } from "@/lib/store";
import { requireOps } from "@/lib/ops-guard";
import { sanitizeSite } from "@/lib/site-ops";
import { audit } from "@/lib/tenants";

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  try {
    await requireOps();
  } catch {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }
  const t = await store.getTenant(params.id);
  if (!t) return NextResponse.json({ error: "not found" }, { status: 404 });
  t.site.draft = sanitizeSite(await req.json().catch(() => ({})), t.site.draft);
  t.site.lastGeneratedAt = new Date().toISOString();
  await store.saveTenant(t);
  await audit(t.id, "ops", "Edited website draft");
  return NextResponse.json({ draft: t.site.draft });
}

import { NextResponse } from "next/server";
import { store } from "@/lib/store";
import { requireOps } from "@/lib/auth/ops";
import { sanitizeSite } from "@/lib/site-ops";
import { audit, OPS } from "@/lib/tenants";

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
  await audit(t.id, OPS, "Edited website draft");
  return NextResponse.json({ draft: t.site.draft });
}

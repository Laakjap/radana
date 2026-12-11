import { NextResponse } from "next/server";
import { clinicRoute } from "@/lib/auth/route";
import { sanitizeSite } from "@/lib/site-ops";
import { writeWithAi } from "@/lib/ai-writer";

// Drafts website text for the session's own clinic (clinicRoute). Uses the
// editor's current, unsaved content; saves nothing.
export const POST = clinicRoute(async (ctx, req) => {
  const body = (await req.json().catch(() => ({}))) as { field?: unknown; itemId?: unknown; draft?: unknown };
  const draft = sanitizeSite(body.draft, ctx.tenant.site.draft);
  const r = await writeWithAi(ctx.tenant.id, body.field, draft, typeof body.itemId === "string" ? body.itemId : undefined);
  return NextResponse.json(r);
});

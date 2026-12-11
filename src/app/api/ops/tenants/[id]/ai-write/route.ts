import { NextResponse } from "next/server";
import { store } from "@/lib/store";
import { requireOps } from "@/lib/auth/ops";
import { errorResponse } from "@/lib/auth/route";
import { sanitizeSite } from "@/lib/site-ops";
import { writeWithAi } from "@/lib/ai-writer";

export async function POST(req: Request, { params }: { params: { id: string } }) {
  try {
    await requireOps();
  } catch {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }
  try {
    const t = await store.getTenant(params.id);
    if (!t) return NextResponse.json({ error: "Not found." }, { status: 404 });
    const body = (await req.json().catch(() => ({}))) as { field?: unknown; itemId?: unknown; draft?: unknown };
    const draft = sanitizeSite(body.draft, t.site.draft);
    return NextResponse.json(await writeWithAi(t.id, body.field, draft, typeof body.itemId === "string" ? body.itemId : undefined));
  } catch (e) {
    return errorResponse(e);
  }
}

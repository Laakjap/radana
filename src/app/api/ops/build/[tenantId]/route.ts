import { NextResponse } from "next/server";
import { requireOps } from "@/lib/auth/ops";
import { errorResponse } from "@/lib/auth/route";
import * as custom from "@/lib/custom-sites";

export const maxDuration = 300; // a full page from the AI can take a minute or two

// One endpoint for Ops' Build with AI actions: start, build, review link, publish, unpublish.
export async function POST(req: Request, { params }: { params: { tenantId: string } }) {
  try {
    await requireOps();
  } catch {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }
  try {
    const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    switch (b.action) {
      case "start": await custom.startCustomSite(params.tenantId, b.brief); return NextResponse.json({ ok: true });
      case "build": return NextResponse.json({ ok: true, ...(await custom.buildVersion(params.tenantId, b.request, { extraRound: b.extraRound === true })) });
      case "review": return NextResponse.json({ ok: true, url: await custom.reviewLink(params.tenantId) });
      case "publish": await custom.publishCustom(params.tenantId, b.version); return NextResponse.json({ ok: true });
      case "unpublish": await custom.unpublishCustom(params.tenantId); return NextResponse.json({ ok: true });
      default: return NextResponse.json({ error: "Unknown action." }, { status: 400 });
    }
  } catch (e) {
    return errorResponse(e);
  }
}

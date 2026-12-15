import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { requireOps } from "@/lib/auth/ops";
import { errorResponse } from "@/lib/auth/route";
import { confirmProposal } from "@/lib/ops/assistant";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try { await requireOps(); } catch { return NextResponse.json({ error: "Not signed in" }, { status: 401 }); }
  try {
    const body = (await req.json().catch(() => ({}))) as { token?: unknown };
    const origin = process.env.APP_ORIGIN || new URL(req.url).origin;
    const r = await confirmProposal(body.token, origin);
    revalidatePath("/ops", "layout");
    return NextResponse.json(r);
  } catch (e) {
    return errorResponse(e);
  }
}

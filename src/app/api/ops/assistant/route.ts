import { NextResponse } from "next/server";
import { requireOps } from "@/lib/auth/ops";
import { errorResponse } from "@/lib/auth/route";
import { chat } from "@/lib/ops/assistant";

export const dynamic = "force-dynamic";
export const maxDuration = 60; // a few tool rounds with Claude

export async function POST(req: Request) {
  try { await requireOps(); } catch { return NextResponse.json({ error: "Not signed in" }, { status: 401 }); }
  try {
    const body = (await req.json().catch(() => ({}))) as { turns?: unknown };
    return NextResponse.json(await chat(body.turns));
  } catch (e) {
    return errorResponse(e);
  }
}

// POST /api/demo/dantya: { lang } starts a conversation; { state, text, lang } takes the next turn.
// Text only: turning speech into text and back is the voice layer's job (src/lib/voice).
import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/auth/route";
import { startTalk, takeTurn } from "@/lib/dantya/turn";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function POST(req: Request) {
  try {
    const ip = req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    const body = (await req.json().catch(() => ({}))) as { state?: unknown; text?: unknown; lang?: unknown };
    return NextResponse.json(body.state ? await takeTurn(body, ip) : await startTalk(body.lang, ip));
  } catch (e) {
    return errorResponse(e, "Talk to Dantya");
  }
}

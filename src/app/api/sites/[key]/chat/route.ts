import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/auth/route";
import { siteChatReply } from "@/lib/site-chat";

export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: { key: string } }) {
  try {
    const ip = req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    const body = (await req.json().catch(() => ({}))) as { turns?: unknown };
    return NextResponse.json(await siteChatReply(decodeURIComponent(params.key), body.turns, ip));
  } catch (e) {
    return errorResponse(e);
  }
}

import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/auth/route";
import { chatReply } from "@/lib/chat";

export async function POST(req: Request) {
  const ip = req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  try {
    const body = await req.json().catch(() => ({}));
    return NextResponse.json({ reply: await chatReply(ip, body.turns) });
  } catch (e) {
    return errorResponse(e);
  }
}

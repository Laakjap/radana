import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/auth/route";
import { takeLead } from "@/lib/chat";

export async function POST(req: Request) {
  const ip = req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  try {
    await takeLead(ip, await req.json().catch(() => ({})));
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}

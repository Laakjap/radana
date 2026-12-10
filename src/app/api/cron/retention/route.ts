import { NextResponse } from "next/server";
import { runRetention, cronAuthorized, clockOverrideAllowed } from "@/lib/retention";

export const dynamic = "force-dynamic";

// Vercel Cron calls this daily (vercel.json) with "Authorization: Bearer <CRON_SECRET>".
export async function GET(req: Request) {
  if (!cronAuthorized(req.headers.get("authorization"))) return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  let now = new Date();
  const at = new URL(req.url).searchParams.get("now");
  if (at) {
    if (!clockOverrideAllowed()) return NextResponse.json({ error: "Test clock is not allowed here" }, { status: 400 });
    now = new Date(at);
    if (isNaN(now.getTime())) return NextResponse.json({ error: "Bad date" }, { status: 400 });
  }
  const r = await runRetention(now);
  return NextResponse.json({ ok: true, ...r });
}

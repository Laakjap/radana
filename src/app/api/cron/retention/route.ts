import { NextResponse } from "next/server";
import { runRetention, cronAuthorized, clockOverrideAllowed } from "@/lib/retention";
import { sendDigest } from "@/lib/ops/digest";

export const dynamic = "force-dynamic";

// Vercel Cron calls this daily (also sends the Ops morning digest) (vercel.json) with "Authorization: Bearer <CRON_SECRET>".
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
  // The morning email to Ops. A failure here never stops the clean-up above.
  let digest = false;
  try { digest = await sendDigest(now); } catch (e) { console.error("Ops digest failed", e); }
  return NextResponse.json({ ok: true, ...r, digest });
}

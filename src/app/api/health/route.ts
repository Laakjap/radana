import { NextResponse } from "next/server";
import { runChecks } from "@/lib/health";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

// For an uptime monitor: OK or not, and how long it took. No details are shown publicly.
export async function GET() {
  try {
    const r = await runChecks();
    return NextResponse.json({ ok: r.ok, ms: r.ms }, { status: r.ok ? 200 : 503 });
  } catch {
    return NextResponse.json({ ok: false }, { status: 503 });
  }
}

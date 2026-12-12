import { NextResponse } from "next/server";
import { requireOps } from "@/lib/auth/ops";
import { runChecks } from "@/lib/health";

export const dynamic = "force-dynamic";

export async function GET() {
  try { await requireOps(); } catch { return NextResponse.json({ error: "Not signed in" }, { status: 401 }); }
  return NextResponse.json(await runChecks());
}

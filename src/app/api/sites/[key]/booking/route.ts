import { NextResponse } from "next/server";
import { findTenantByKey } from "@/lib/resolve";
import { takeBooking } from "@/lib/booking";

export async function POST(req: Request, { params }: { params: { key: string } }) {
  const key = decodeURIComponent(params.key);
  // Demo sites show the form but never store anything.
  if (key.startsWith("demo-")) return NextResponse.json({ ok: true, demo: true });
  const ip = req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const body = await req.json().catch(() => null);
  const t = await findTenantByKey(key);
  const r = await takeBooking(t, body, ip);
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
  return NextResponse.json({ ok: true });
}

import { NextResponse } from "next/server";
import { clinicRoute } from "@/lib/auth/route";
import * as desk from "@/lib/clinic/desk";

// Book an appointment, or a walk-in (checked in at once).
export const POST = clinicRoute(async (ctx, req) => {
  const body = await req.json().catch(() => ({}));
  const a = body.walkIn ? await desk.walkIn(ctx, body) : await desk.book(ctx, body);
  return NextResponse.json({ ok: true, id: a.id });
});

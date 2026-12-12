import { NextResponse } from "next/server";
import { clinicRoute } from "@/lib/auth/route";
import * as desk from "@/lib/clinic/desk";

// { status } moves it (check in, in chair, done, no-show, cancel); { move: {date, time, ...} } reschedules.
export const PATCH = clinicRoute<{ id: string }>(async (ctx, req, params) => {
  const body = await req.json().catch(() => ({}));
  if (body.move) await desk.reschedule(ctx, params.id, body.move);
  else await desk.setStatus(ctx, params.id, body.status);
  return NextResponse.json({ ok: true });
});

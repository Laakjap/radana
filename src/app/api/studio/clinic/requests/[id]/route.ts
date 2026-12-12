import { NextResponse } from "next/server";
import { clinicRoute } from "@/lib/auth/route";
import * as desk from "@/lib/clinic/desk";

// { accept: {date, time, chairId, doctorLoginId, minutes} } puts it on the calendar; { close: true } closes it.
export const POST = clinicRoute<{ id: string }>(async (ctx, req, params) => {
  const body = await req.json().catch(() => ({}));
  if (body.close) await desk.closeRequest(ctx, params.id);
  else await desk.acceptRequest(ctx, params.id, body.accept ?? {});
  return NextResponse.json({ ok: true });
});

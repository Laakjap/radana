import { NextResponse } from "next/server";
import { clinicRoute } from "@/lib/auth/route";
import * as visits from "@/lib/clinic/visits";

export const POST = clinicRoute<{ id: string }>(async (ctx, _req, params) => {
  await visits.markDeskDone(ctx, params.id);
  return NextResponse.json({ ok: true });
});

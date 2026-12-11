import { NextResponse } from "next/server";
import { clinicRoute } from "@/lib/auth/route";
import * as visits from "@/lib/clinic/visits";

// Saves the draft; with { send: true } signs it and hands it to reception.
export const PATCH = clinicRoute<{ id: string }>(async (ctx, req, params) => {
  const body = await req.json().catch(() => ({}));
  const v = body.send ? await visits.signAndSend(ctx, params.id, body) : await visits.saveVisit(ctx, params.id, body);
  return NextResponse.json({ ok: true, status: v.status, updatedAt: v.updatedAt });
});

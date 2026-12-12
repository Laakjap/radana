import { NextResponse } from "next/server";
import { clinicRoute } from "@/lib/auth/route";
import * as visits from "@/lib/clinic/visits";

// Opens (or creates) the visit for an appointment.
export const POST = clinicRoute(async (ctx, req) => {
  const body = await req.json().catch(() => ({}));
  const r = await visits.openVisit(ctx, String(body.appointmentId ?? ""));
  return NextResponse.json({ ok: true, id: r.visit.id });
});

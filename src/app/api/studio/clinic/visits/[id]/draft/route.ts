import { NextResponse } from "next/server";
import { clinicRoute } from "@/lib/auth/route";
import * as visits from "@/lib/clinic/visits";

export const POST = clinicRoute<{ id: string }>(async (ctx, _req, params) => {
  const r = await visits.draftFromTranscript(ctx, params.id);
  return NextResponse.json({ ok: true, notes: r.visit.notes, teeth: r.visit.teeth, suggested: r.suggested });
});

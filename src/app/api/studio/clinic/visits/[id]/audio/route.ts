import { NextResponse } from "next/server";
import { clinicRoute } from "@/lib/auth/route";
import * as visits from "@/lib/clinic/visits";

// One piece of the consult recording. Transcribed and dropped; the audio is never stored.
export const POST = clinicRoute<{ id: string }>(async (ctx, req, params) => {
  const form = await req.formData();
  const f = form.get("audio");
  const r = await visits.addAudioPiece(ctx, params.id, f instanceof Blob ? f : null, form.get("consent") === "yes");
  return NextResponse.json({ ok: true, ...r });
});

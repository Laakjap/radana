import { NextResponse } from "next/server";
import { clinicRoute } from "@/lib/auth/route";
import * as patients from "@/lib/clinic/patients";

export const PATCH = clinicRoute<{ id: string }>(async (ctx, req, params) => {
  await patients.updatePatient(ctx, params.id, await req.json().catch(() => ({})));
  return NextResponse.json({ ok: true });
});

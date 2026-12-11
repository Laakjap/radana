import { NextResponse } from "next/server";
import { clinicRoute } from "@/lib/auth/route";
import * as settings from "@/lib/clinic/settings";

export const PATCH = clinicRoute<{ id: string }>(async (ctx, req, params) => {
  await settings.updateChair(ctx, params.id, await req.json().catch(() => ({})));
  return NextResponse.json({ ok: true });
});

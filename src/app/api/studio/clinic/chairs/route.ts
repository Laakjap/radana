import { NextResponse } from "next/server";
import { clinicRoute } from "@/lib/auth/route";
import * as settings from "@/lib/clinic/settings";

export const POST = clinicRoute(async (ctx, req) => {
  const body = await req.json().catch(() => ({}));
  await settings.addChair(ctx, body.name);
  return NextResponse.json({ ok: true });
});

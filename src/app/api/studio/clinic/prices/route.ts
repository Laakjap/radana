import { NextResponse } from "next/server";
import { clinicRoute } from "@/lib/auth/route";
import * as settings from "@/lib/clinic/settings";

export const POST = clinicRoute(async (ctx, req) => {
  await settings.addPrice(ctx, await req.json().catch(() => ({})));
  return NextResponse.json({ ok: true });
});

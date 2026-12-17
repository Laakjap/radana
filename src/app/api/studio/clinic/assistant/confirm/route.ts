import { NextResponse } from "next/server";
import { clinicRoute } from "@/lib/auth/route";
import { confirmClinicChange } from "@/lib/clinic/assistant";

export const dynamic = "force-dynamic";

export const POST = clinicRoute(async (ctx, req) => {
  const body = (await req.json().catch(() => ({}))) as { token?: unknown };
  return NextResponse.json({ ok: true, message: await confirmClinicChange(ctx, body.token) });
});

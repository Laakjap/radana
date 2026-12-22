import { NextResponse } from "next/server";
import { clinicRoute } from "@/lib/auth/route";
import { closeUrgent } from "@/lib/dantya/urgent";

export const POST = clinicRoute<{ id: string }>(async (ctx, _req, params) => {
  await closeUrgent(ctx, params.id);
  return NextResponse.json({ ok: true });
});

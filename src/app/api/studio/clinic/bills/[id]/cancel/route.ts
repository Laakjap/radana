import { NextResponse } from "next/server";
import { clinicRoute } from "@/lib/auth/route";
import * as billing from "@/lib/clinic/billing";

export const POST = clinicRoute<{ id: string }>(async (ctx, req, params) => {
  const body = await req.json().catch(() => ({}));
  await billing.cancelBill(ctx, params.id, body.reason);
  return NextResponse.json({ ok: true });
});

import { NextResponse } from "next/server";
import { clinicRoute } from "@/lib/auth/route";
import * as billing from "@/lib/clinic/billing";

export const POST = clinicRoute<{ id: string }>(async (ctx, req, params) => {
  const inv = await billing.takePayment(ctx, params.id, await req.json().catch(() => ({})));
  return NextResponse.json({ ok: true, status: inv.status, paidPaise: inv.paidPaise });
});

import { NextResponse } from "next/server";
import { clinicRoute } from "@/lib/auth/route";
import * as billing from "@/lib/clinic/billing";

export const POST = clinicRoute(async (ctx, req) => {
  const r = await billing.createBill(ctx, await req.json().catch(() => ({})));
  return NextResponse.json({ ok: true, id: r.invoice.id, receiptUrl: r.receiptUrl });
});

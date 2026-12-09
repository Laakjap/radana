import { NextResponse } from "next/server";
import { clinicRoute } from "@/lib/auth/route";
import { setMyBookingStatus } from "@/lib/studio";
import type { BookingStatus } from "@/lib/types";

export const PATCH = clinicRoute<{ id: string }>(async (ctx, req, params) => {
  const body = await req.json().catch(() => ({}));
  await setMyBookingStatus(ctx, params.id, String(body.status) as BookingStatus);
  return NextResponse.json({ ok: true });
});

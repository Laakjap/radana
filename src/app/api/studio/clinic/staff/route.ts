import { NextResponse } from "next/server";
import { clinicRoute } from "@/lib/auth/route";
import * as staff from "@/lib/clinic/staff";

// Owner adds a person; the setup link comes back so it can also be sent on WhatsApp.
export const POST = clinicRoute(async (ctx, req) => {
  const r = await staff.inviteStaff(ctx, await req.json().catch(() => ({})));
  return NextResponse.json({ ok: true, link: r.link });
});

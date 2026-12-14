import { NextResponse } from "next/server";
import { clinicRoute } from "@/lib/auth/route";
import * as staff from "@/lib/clinic/staff";

// { role } changes the role; { name } renames; { resend: true } sends a new setup link.
export const PATCH = clinicRoute<{ loginId: string }>(async (ctx, req, params) => {
  const body = await req.json().catch(() => ({}));
  if (body.resend) return NextResponse.json({ ok: true, link: (await staff.resendInvite(ctx, params.loginId)).link });
  if (body.name !== undefined) { await staff.renameStaff(ctx, params.loginId, body.name); return NextResponse.json({ ok: true }); }
  await staff.changeRole(ctx, params.loginId, body.role);
  return NextResponse.json({ ok: true });
});

export const DELETE = clinicRoute<{ loginId: string }>(async (ctx, _req, params) => {
  await staff.removeStaff(ctx, params.loginId);
  return NextResponse.json({ ok: true });
});

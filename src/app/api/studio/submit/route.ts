import { NextResponse } from "next/server";
import { clinicRoute } from "@/lib/auth/route";
import { submitSite } from "@/lib/studio";

export const POST = clinicRoute(async (ctx) => {
  await submitSite(ctx);
  return NextResponse.json({ ok: true });
});

import { NextResponse } from "next/server";
import { clinicRoute } from "@/lib/auth/route";
import { acceptInStudio } from "@/lib/terms";

export const POST = clinicRoute(async (ctx) => {
  await acceptInStudio(ctx);
  return NextResponse.json({ ok: true });
});

import { NextResponse } from "next/server";
import { clinicRoute } from "@/lib/auth/route";
import { clinicChat } from "@/lib/clinic/assistant";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export const POST = clinicRoute(async (ctx, req) => {
  const body = (await req.json().catch(() => ({}))) as { turns?: unknown };
  return NextResponse.json(await clinicChat(ctx, body.turns));
});

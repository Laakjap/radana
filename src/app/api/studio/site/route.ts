import { NextResponse } from "next/server";
import { clinicRoute } from "@/lib/auth/route";
import { saveDraft } from "@/lib/studio";

export const PATCH = clinicRoute(async (ctx, req) => {
  const draft = await saveDraft(ctx, await req.json().catch(() => ({})));
  return NextResponse.json({ draft });
});

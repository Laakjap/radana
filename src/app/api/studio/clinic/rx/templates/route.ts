import { NextResponse } from "next/server";
import { clinicRoute } from "@/lib/auth/route";
import { HttpError } from "@/lib/auth/errors";
import { featureOn } from "@/lib/features";
import { saveTemplate, deleteTemplate } from "@/lib/clinic/rx";

export const dynamic = "force-dynamic";
const gate = async () => { if (!(await featureOn("prescriptions"))) throw new HttpError(404, "Prescriptions are switched off."); };

export const POST = clinicRoute(async (ctx, req) => {
  await gate();
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  return NextResponse.json({ templates: await saveTemplate(ctx, body) });
});

export const DELETE = clinicRoute(async (ctx, req) => {
  await gate();
  return NextResponse.json({ templates: await deleteTemplate(ctx, new URL(req.url).searchParams.get("id") ?? "") });
});

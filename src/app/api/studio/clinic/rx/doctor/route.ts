import { NextResponse } from "next/server";
import { clinicRoute } from "@/lib/auth/route";
import { HttpError } from "@/lib/auth/errors";
import { featureOn } from "@/lib/features";
import { saveDoctorDetails } from "@/lib/clinic/rx";

export const dynamic = "force-dynamic";

export const PUT = clinicRoute(async (ctx, req) => {
  if (!(await featureOn("prescriptions"))) throw new HttpError(404, "Prescriptions are switched off.");
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  return NextResponse.json({ doctor: await saveDoctorDetails(ctx, body) });
});

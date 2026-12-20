import { NextResponse } from "next/server";
import { clinicRoute } from "@/lib/auth/route";
import { HttpError } from "@/lib/auth/errors";
import { featureOn } from "@/lib/features";
import { importPatients } from "@/lib/clinic/import";

export const dynamic = "force-dynamic";

export const POST = clinicRoute(async (ctx, req) => {
  if (!(await featureOn("patient_import"))) throw new HttpError(404, "Patient import is switched off.");
  const body = (await req.json().catch(() => ({}))) as { rows?: unknown; dryRun?: unknown; firstRow?: unknown };
  return NextResponse.json(await importPatients(ctx, body.rows, { dryRun: body.dryRun !== false, firstRow: Number(body.firstRow) || 2 }));
});

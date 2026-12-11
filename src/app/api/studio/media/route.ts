import { NextResponse } from "next/server";
import { clinicRoute } from "@/lib/auth/route";
import { uploadClinicImage } from "@/lib/media";
import { audit, loginActor } from "@/lib/tenants";

// A clinic uploads a photo for its own site. The clinic comes from the session (clinicRoute).
export const POST = clinicRoute(async (ctx, req) => {
  const form = await req.formData().catch(() => null);
  const url = await uploadClinicImage(ctx.tenant.id, form?.get("file"));
  await audit(ctx.tenant.id, loginActor(ctx.login), "Uploaded a website photo");
  return NextResponse.json({ url });
});

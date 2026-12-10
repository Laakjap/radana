import { NextResponse } from "next/server";
import { store } from "@/lib/store";
import { requireOps } from "@/lib/auth/ops";
import { errorResponse } from "@/lib/auth/route";
import { uploadClinicImage } from "@/lib/media";
import { audit, OPS } from "@/lib/tenants";

export async function POST(req: Request, { params }: { params: { id: string } }) {
  try {
    await requireOps();
  } catch {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }
  try {
    const t = await store.getTenant(params.id);
    if (!t) return NextResponse.json({ error: "Not found." }, { status: 404 });
    const form = await req.formData().catch(() => null);
    const url = await uploadClinicImage(t.id, form?.get("file"));
    await audit(t.id, OPS, "Uploaded a website photo");
    return NextResponse.json({ url });
  } catch (e) {
    return errorResponse(e);
  }
}

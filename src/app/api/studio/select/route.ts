import { NextResponse } from "next/server";
import { requireStudioLogin } from "@/lib/auth/clinic-scope";
import { errorResponse } from "@/lib/auth/route";
import { notFound, HttpError } from "@/lib/auth/errors";
import { STUDIO_COOKIE, STUDIO_TTL_S, sealStudio, cookieOptions } from "@/lib/auth/session";
import { store } from "@/lib/store";

// Switch clinic without signing in again (BR-51). The choice is checked
// against the login's memberships here, and again on every later request.
export async function POST(req: Request) {
  try {
    const { session, login } = await requireStudioLogin();
    const body = await req.json().catch(() => ({}));
    const tenantId = String(body.tenantId ?? "");
    const m = tenantId ? await store.getMembership(login.id, tenantId) : null;
    if (!m) throw notFound();
    const t = await store.getTenant(tenantId);
    if (!t) throw notFound();
    if (t.status === "suspended") throw new HttpError(403, "This clinic's account is paused. Contact Radana.");
    if (t.status !== "approved") throw notFound();
    const res = NextResponse.json({ ok: true });
    // Keep the original sign-in time: switching clinic doesn't extend the 12-hour session.
    res.cookies.set(STUDIO_COOKIE, await sealStudio({ ...session, tenantId }), cookieOptions(Math.max(60, Math.floor((session.iat + STUDIO_TTL_S * 1000 - Date.now()) / 1000))));
    return res;
  } catch (e) {
    return errorResponse(e);
  }
}

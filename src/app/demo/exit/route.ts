import { NextRequest, NextResponse } from "next/server";
import { STUDIO_COOKIE, openStudio } from "@/lib/auth/session";
import { isDemoTenant } from "@/lib/demo-guard";

// GET /demo/exit: ends the demo session. A real clinic's session is left alone.
export async function GET(req: NextRequest) {
  const res = NextResponse.redirect(new URL("/demo", req.url));
  const s = await openStudio(req.cookies.get(STUDIO_COOKIE)?.value);
  if (s?.tenantId && (await isDemoTenant(s.tenantId))) res.cookies.delete(STUDIO_COOKIE);
  return res;
}

import { NextResponse } from "next/server";
import { store } from "@/lib/store";
import { visitorHash } from "@/lib/auth/crypto";
import { STUDIO_COOKIE, STUDIO_TTL_S, sealStudio, cookieOptions } from "@/lib/auth/session";
import { ensureDemo, DEMO_ROLES, DEMO_ENTERS_PER_HOUR, type DemoRole } from "@/lib/demo-mode";
import { DATE_RE } from "@/lib/clinic/time";

export const maxDuration = 30;
const HOME: Record<DemoRole, string> = { owner: "/studio/owner", reception: "/studio/today", doctor: "/studio/doctor" };

// GET /demo/enter?role=reception — opens the shared demo clinic as that role. Demo logins have no
// password and belong only to the demo clinic, so this never opens a real clinic.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const role = url.searchParams.get("role") as DemoRole;
  if (!DEMO_ROLES.includes(role)) return NextResponse.redirect(new URL("/demo", url));
  const ip = req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if ((await store.hit(`demo:${visitorHash(ip)}:${new Date().toISOString().slice(0, 13)}`)) > DEMO_ENTERS_PER_HOUR) {
    return NextResponse.redirect(new URL("/demo?busy=1", url));
  }
  const { tenant, logins } = await ensureDemo();
  const login = logins[role];
  // ?date= opens reception on that day, so a booking just made with Dantya is on screen.
  const date = url.searchParams.get("date") ?? "";
  const res = NextResponse.redirect(new URL(role === "reception" && DATE_RE.test(date) ? `${HOME[role]}?date=${date}` : HOME[role], url));
  res.cookies.set(STUDIO_COOKIE, await sealStudio({ loginId: login.id, sv: login.sessionVersion, tenantId: tenant.id, iat: Date.now() }), cookieOptions(Math.min(4 * 60 * 60, STUDIO_TTL_S)));
  return res;
}

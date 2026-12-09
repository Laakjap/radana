import { NextRequest, NextResponse } from "next/server";
import { OPS_COOKIE, verifyOpsSession } from "./lib/auth";

// Hosts that serve the Radana app itself (marketing site, onboarding, Studio, Ops).
// Every other host is a clinic website:
//   <slug>.radana.in        -> /sites/<slug>/...
//   any custom domain        -> /sites/d~<host>/...
const ROOT = (process.env.NEXT_PUBLIC_ROOT_DOMAIN || "radana.in").toLowerCase();
const EXTRA_APP_HOSTS = (process.env.APP_HOSTS || "").split(",").map((h) => h.trim().toLowerCase()).filter(Boolean);

function isAppHost(host: string) {
  return (
    host === ROOT ||
    host === `www.${ROOT}` ||
    host === "localhost" ||
    host === "127.0.0.1" ||
    host.endsWith(".vercel.app") ||
    EXTRA_APP_HOSTS.includes(host)
  );
}

export async function middleware(req: NextRequest) {
  const url = req.nextUrl;
  const host = (req.headers.get("host") || "").toLowerCase().replace(/:\d+$/, "");
  const path = url.pathname;

  // 1. Clinic websites on their own host.
  if (!isAppHost(host)) {
    if (path.startsWith("/_next") || path.startsWith("/api/") || path === "/favicon.ico") return NextResponse.next();
    const key = host.endsWith(`.${ROOT}`) ? host.slice(0, -(ROOT.length + 1)) : `d~${host}`;
    const rewritten = url.clone();
    rewritten.pathname = `/sites/${key}${path === "/" ? "" : path}`;
    return NextResponse.rewrite(rewritten);
  }

  // 2. Old prototype path.
  if (path === "/admin" || path.startsWith("/admin/")) {
    return NextResponse.redirect(new URL("/ops", req.url));
  }

  // 3. Ops is private.
  const isOpsPage = path === "/ops" || (path.startsWith("/ops/") && !path.startsWith("/ops/login"));
  const isOpsApi = path.startsWith("/api/ops/") && path !== "/api/ops/login";
  if (isOpsPage || isOpsApi) {
    const ok = await verifyOpsSession(req.cookies.get(OPS_COOKIE)?.value);
    if (!ok) {
      if (isOpsApi) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
      const login = new URL("/ops/login", req.url);
      login.searchParams.set("next", path);
      return NextResponse.redirect(login);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};

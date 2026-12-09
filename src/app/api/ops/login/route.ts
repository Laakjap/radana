import { NextResponse } from "next/server";
import { OPS_COOKIE, OPS_MAX_AGE, checkOpsPassword, makeOpsSession } from "@/lib/auth";

const attempts = new Map<string, number[]>();

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const now = Date.now();
  const recent = (attempts.get(ip) || []).filter((t) => now - t < 15 * 60 * 1000);
  if (recent.length >= 10) return NextResponse.json({ error: "Too many attempts. Try again in 15 minutes." }, { status: 429 });
  const { password } = await req.json().catch(() => ({ password: "" }));
  if (!process.env.OPS_PASSWORD) return NextResponse.json({ error: "OPS_PASSWORD is not set on the server." }, { status: 500 });
  if (!checkOpsPassword(String(password || ""))) {
    attempts.set(ip, [...recent, now]);
    return NextResponse.json({ error: "Wrong password" }, { status: 401 });
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(OPS_COOKIE, await makeOpsSession(), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: OPS_MAX_AGE,
  });
  return res;
}

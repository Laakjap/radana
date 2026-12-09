import { NextResponse } from "next/server";
import { z } from "zod";
import { opsSignIn } from "@/lib/auth/ops";
import { OPS_COOKIE, OPS_TTL_S, sealOps, cookieOptions } from "@/lib/auth/session";
import { audit, OPS } from "@/lib/tenants";

const Body = z.object({ email: z.string().max(200), password: z.string().max(200), code: z.string().max(10) });

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Enter your email, password and authenticator code." }, { status: 422 });
  const { email, password, code } = parsed.data;
  const r = await opsSignIn(email, password, code.replace(/\s/g, ""));
  if (!r.ok) return NextResponse.json({ error: r.message }, { status: 401 });
  await audit(null, OPS, "Ops signed in");
  const res = NextResponse.json({ ok: true });
  res.cookies.set(OPS_COOKIE, await sealOps({ ops: true, iat: Date.now() }), cookieOptions(OPS_TTL_S));
  return res;
}

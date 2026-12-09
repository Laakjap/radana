import { NextResponse } from "next/server";
import { z } from "zod";
import { signIn, normEmail } from "@/lib/auth/studio";
import { STUDIO_COOKIE, STUDIO_TTL_S, sealStudio, cookieOptions } from "@/lib/auth/session";
import { myClinics } from "@/lib/studio";
import { audit, loginActor } from "@/lib/tenants";

const Body = z.object({ email: z.string().max(200), password: z.string().max(200) });

// Signs in, then opens the clinic straight away when the login has only one (BR-51).
export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Enter your email and password." }, { status: 422 });
  const r = await signIn(normEmail(parsed.data.email), parsed.data.password);
  if (!r.ok) return NextResponse.json({ error: r.message }, { status: r.reason === "locked" ? 429 : 401 });
  const clinics = await myClinics(r.login.id);
  const open = clinics.filter((c) => !c.suspended);
  const tenantId = clinics.length === 1 && open.length === 1 ? open[0].id : null;
  for (const c of clinics) await audit(c.id, loginActor(r.login), "Signed in to Studio");
  const res = NextResponse.json({ ok: true, next: tenantId ? "/studio/site" : "/studio/choose" });
  res.cookies.set(STUDIO_COOKIE, await sealStudio({ loginId: r.login.id, sv: r.login.sessionVersion, tenantId, iat: Date.now() }), cookieOptions(STUDIO_TTL_S));
  return res;
}

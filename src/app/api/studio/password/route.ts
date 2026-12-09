import { NextResponse } from "next/server";
import { z } from "zod";
import { setPasswordWithLink, checkLink } from "@/lib/auth/studio";
import { errorResponse } from "@/lib/auth/route";
import { STUDIO_COOKIE } from "@/lib/auth/session";

const Body = z.object({ token: z.string().min(20).max(100), password: z.string().max(200) });

// Is this setup / reset link still usable? (Used by the page before showing the form.)
export async function PUT(req: Request) {
  const body = await req.json().catch(() => ({}));
  const link = await checkLink(String(body.token ?? ""));
  return NextResponse.json({ ok: !!link, purpose: link?.purpose ?? null });
}

// Set a password with a one-time link (BR-14, BR-60). Signs out every session of that login.
export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "This link has expired or was already used. Ask Radana for a new one." }, { status: 410 });
  try {
    await setPasswordWithLink(parsed.data.token, parsed.data.password);
    const res = NextResponse.json({ ok: true });
    res.cookies.set(STUDIO_COOKIE, "", { path: "/", maxAge: 0 });
    return res;
  } catch (e) {
    return errorResponse(e);
  }
}

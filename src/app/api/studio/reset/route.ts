import { NextResponse } from "next/server";
import { z } from "zod";
import { store } from "@/lib/store";
import { issueLink, normEmail, emailOk } from "@/lib/auth/studio";
import { sha256 } from "@/lib/auth/crypto";

const Body = z.object({ email: z.string().max(200) });
const SAME = { ok: true, message: "If that email has a Studio login, we've sent it a link. It works once, for 1 hour." };

// Forgotten password: email a 1-hour, single-use link (BR-60). The answer is
// the same whether or not the email exists, so it can't be used to find logins.
export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  const email = normEmail(parsed.success ? parsed.data.email : "");
  if (!emailOk(email)) return NextResponse.json({ error: "Enter a valid email." }, { status: 422 });
  const hour = new Date().toISOString().slice(0, 13);
  if ((await store.hit(`reset:${sha256(email).slice(0, 24)}:${hour}`)) > 3) return NextResponse.json(SAME);
  const login = await store.getLoginByEmail(email);
  if (login && login.status === "active") {
    const token = await issueLink(login.id, "reset");
    const origin = process.env.APP_ORIGIN || new URL(req.url).origin;
    // The link travels only in secretData, which AALY renders but never stores.
    await store.sendEmail("studio_reset", email, {}, { link: `${origin}/studio/setup#${token}` });
  }
  return NextResponse.json(SAME);
}

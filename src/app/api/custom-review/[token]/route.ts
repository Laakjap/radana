import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/auth/route";
import { clinicReply } from "@/lib/custom-sites";
import { store } from "@/lib/store";

// The clinic's answer on its private review link: approve, or what to change.
export async function POST(req: Request, { params }: { params: { token: string } }) {
  try {
    const n = await store.hit(`custom-review:${params.token.slice(0, 16)}:${new Date().toISOString().slice(0, 13)}`);
    if (n > 30) return NextResponse.json({ error: "Too many messages. Try again in an hour." }, { status: 429 });
    await clinicReply(params.token, await req.json().catch(() => ({})));
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}

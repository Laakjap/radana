import { NextResponse } from "next/server";
import { requireOps } from "@/lib/auth/ops";
import { markLead } from "@/lib/chat";

export async function POST(req: Request) {
  try { await requireOps(); } catch { return NextResponse.json({ error: "Not signed in" }, { status: 401 }); }
  const b = await req.json().catch(() => ({}));
  await markLead(String(b.at ?? ""), b.done === true);
  return NextResponse.json({ ok: true });
}

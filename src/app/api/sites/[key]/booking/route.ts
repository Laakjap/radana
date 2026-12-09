import { NextResponse } from "next/server";
import { store } from "@/lib/store";
import { findTenantByKey } from "@/lib/resolve";
import { uid } from "@/lib/site-defaults";
import { audit } from "@/lib/tenants";

// Very small in-memory rate limit (per server instance) to stop form spam.
const hits = new Map<string, number[]>();
function limited(ip: string) {
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter((t) => now - t < 60 * 60 * 1000);
  arr.push(now);
  hits.set(ip, arr);
  return arr.length > 8;
}

const clean = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");

export async function POST(req: Request, { params }: { params: { key: string } }) {
  const key = decodeURIComponent(params.key);
  if (key.startsWith("demo-")) return NextResponse.json({ ok: true, demo: true });
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (limited(ip)) return NextResponse.json({ error: "Too many requests" }, { status: 429 });

  const t = await findTenantByKey(key);
  if (!t || t.status !== "approved" || !t.site.published) return NextResponse.json({ error: "Clinic not found" }, { status: 404 });

  const body = await req.json().catch(() => ({}));
  const name = clean(body.name, 80);
  const phone = clean(body.phone, 20).replace(/[^\d+ ]/g, "");
  if (!name || phone.replace(/\D/g, "").length < 10) return NextResponse.json({ error: "Name and phone are required" }, { status: 422 });

  await store.addBooking({
    id: uid(),
    tenantId: t.id,
    createdAt: new Date().toISOString(),
    name,
    phone,
    need: clean(body.need, 120),
    preferredTime: clean(body.preferredTime, 120),
    source: "website",
    status: "new",
  });
  await audit(t.id, "system", `Website booking request from ${name}`);
  return NextResponse.json({ ok: true });
}

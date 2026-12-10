// One-time values (a new setup or preview link) shown to Ops once after an
// action. Sealed in a short-lived httpOnly cookie so they never sit in a URL,
// browser history or server logs.
import { cookies } from "next/headers";
import { sealData, unsealData } from "iron-session";

const NAME = "radana_flash";
const TTL = 300;
const pw = () => (process.env.SESSION_SECRET || "").trim();

export interface Flash { kind: "setup" | "preview"; tenantId: string; email?: string; url: string; phone?: string }

export async function setFlash(f: Flash) {
  cookies().set(NAME, await sealData(f, { password: pw(), ttl: TTL }), { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/ops", maxAge: TTL });
}

export async function readFlash(tenantId: string): Promise<Flash | null> {
  const v = cookies().get(NAME)?.value;
  if (!v) return null;
  try {
    const f = await unsealData<Flash>(v, { password: pw(), ttl: TTL });
    return f?.tenantId === tenantId ? f : null;
  } catch {
    return null;
  }
}

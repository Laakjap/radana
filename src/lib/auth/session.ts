// Sealed session cookies (iron-session's sealData/unsealData: encrypted and
// signed, with a fixed lifetime baked into the seal). Works in middleware too.
import { sealData, unsealData } from "iron-session";

export const STUDIO_COOKIE = "radana_studio";
export const OPS_COOKIE = "radana_ops";
export const STUDIO_TTL_S = 12 * 60 * 60; // BR-62
export const OPS_TTL_S = 8 * 60 * 60; // BR-62

export interface StudioSession {
  loginId: string;
  sv: number; // login.sessionVersion at sign-in; bumped to end every session
  tenantId: string | null; // selected clinic
  iat: number;
}
export interface OpsSession {
  ops: true;
  iat: number;
}

function password() {
  const s = process.env.SESSION_SECRET?.trim();
  if (!s || s.length < 32) throw new Error("Set SESSION_SECRET (32+ random characters)");
  return s;
}

export const sealStudio = (s: StudioSession) => sealData(s, { password: password(), ttl: STUDIO_TTL_S });
export const sealOps = (s: OpsSession) => sealData(s, { password: password(), ttl: OPS_TTL_S });

async function open<T extends { iat: number }>(value: string | undefined, ttl: number, now = Date.now()): Promise<T | null> {
  if (!value) return null;
  try {
    const data = await unsealData<T>(value, { password: password(), ttl });
    if (!data || !Object.keys(data as object).length) return null; // expired or tampered seals come back empty
    // The lifetime counts from sign-in, even if the cookie was re-sealed later (e.g. switching clinic).
    if (typeof data.iat !== "number" || now - data.iat > ttl * 1000 || data.iat > now + 60_000) return null;
    return data;
  } catch {
    return null;
  }
}
export const openStudio = (v: string | undefined, now?: number) => open<StudioSession>(v, STUDIO_TTL_S, now);
export async function openOps(v: string | undefined, now?: number) {
  const s = await open<OpsSession>(v, OPS_TTL_S, now);
  return s?.ops === true ? s : null;
}

export const cookieOptions = (maxAge: number) => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge,
});

// Ops admin sign-in: one password (OPS_PASSWORD) → signed, httpOnly cookie.
// Uses Web Crypto so the same code runs in middleware (edge) and route handlers.
// Swap for Supabase Auth with named Ops users once more than one person needs access.

export const OPS_COOKIE = "radana_ops";
const MAX_AGE_S = 60 * 60 * 12; // 12 hours

function secret() {
  const s = process.env.OPS_SESSION_SECRET || process.env.OPS_PASSWORD;
  if (!s) throw new Error("Set OPS_PASSWORD (and ideally OPS_SESSION_SECRET) in your environment");
  return s;
}

async function hmac(data: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret()), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function makeOpsSession() {
  const exp = Math.floor(Date.now() / 1000) + MAX_AGE_S;
  return `${exp}.${await hmac(String(exp))}`;
}

export async function verifyOpsSession(value: string | undefined) {
  if (!value) return false;
  const [exp, sig] = value.split(".");
  if (!exp || !sig || Number(exp) < Date.now() / 1000) return false;
  const expected = await hmac(exp);
  if (expected.length !== sig.length) return false;
  let diff = 0;
  for (let i = 0; i < sig.length; i++) diff |= expected.charCodeAt(i) ^ sig.charCodeAt(i);
  return diff === 0;
}

export function checkOpsPassword(pw: string) {
  const real = process.env.OPS_PASSWORD;
  if (!real || pw.length !== real.length) return false;
  let diff = 0;
  for (let i = 0; i < pw.length; i++) diff |= pw.charCodeAt(i) ^ real.charCodeAt(i);
  return diff === 0;
}

export const OPS_MAX_AGE = MAX_AGE_S;

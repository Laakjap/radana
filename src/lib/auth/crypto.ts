// Tokens and hashes. Node's crypto only: no hand-rolled primitives.
import { randomBytes, createHash, timingSafeEqual } from "crypto";

/** 32 random bytes, URL-safe. Shown once; only its hash is stored. */
export const randomToken = () => randomBytes(32).toString("base64url");

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export function safeEqual(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * One-way hash of a visitor's IP address for rate limits. Production refuses to
 * run without IP_HASH_SALT: with a known salt, IPv4 addresses could be recovered.
 */
export function visitorHash(ip: string) {
  const salt = process.env.IP_HASH_SALT?.trim();
  if (!salt && process.env.VERCEL_ENV === "production") throw new Error("Set IP_HASH_SALT in Production.");
  return sha256(`${salt || "dev-salt"}:${ip}`).slice(0, 32);
}

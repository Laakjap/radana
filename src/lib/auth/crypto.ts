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

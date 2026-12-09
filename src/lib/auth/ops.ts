// Ops sign-in: email + password (Argon2id hash in OPS_PASSWORD_HASH) + an
// authenticator code (TOTP secret in OPS_TOTP_SECRET). Ops has no AALY login.
import { cookies } from "next/headers";
import { verify as verifyTotp } from "otplib";
import { store } from "../store";
import { verifyPassword } from "./password";
import { safeEqual } from "./crypto";
import { OPS_COOKIE, openOps } from "./session";
import { HttpError } from "./errors";

const MAX_FAILED = 5; // BR-6
const LOCK_MINUTES = 15;
interface OpsLock { failed: number; lockedUntil: string | null }

export async function opsSignIn(email: string, password: string, code: string, now = new Date()) {
  const lock = (await store.getState<OpsLock>("opsLock")) ?? { failed: 0, lockedUntil: null };
  if (lock.lockedUntil && new Date(lock.lockedUntil) > now) {
    return { ok: false as const, message: `Too many attempts. Try again after ${LOCK_MINUTES} minutes.` };
  }
  const want = (process.env.OPS_EMAIL || "").trim().toLowerCase();
  const hash = process.env.OPS_PASSWORD_HASH || "";
  const secret = process.env.OPS_TOTP_SECRET || "";
  if (!want || !hash || !secret) return { ok: false as const, message: "Ops sign-in isn't set up on the server yet." };
  const emailOk = safeEqual(email.trim().toLowerCase(), want);
  const pwOk = await verifyPassword(hash, password);
  let codeOk = false;
  if (/^\d{6}$/.test(code)) {
    try { codeOk = (await verifyTotp({ secret, token: code })).valid; } catch { codeOk = false; }
  }
  if (emailOk && pwOk && codeOk) {
    await store.setState("opsLock", { failed: 0, lockedUntil: null });
    return { ok: true as const };
  }
  const failed = lock.failed + 1;
  await store.setState("opsLock", failed >= MAX_FAILED
    ? { failed: 0, lockedUntil: new Date(now.getTime() + LOCK_MINUTES * 60_000).toISOString() }
    : { failed, lockedUntil: null });
  return { ok: false as const, message: failed >= MAX_FAILED ? `Too many attempts. Try again after ${LOCK_MINUTES} minutes.` : "Those details don't match." };
}

/** Defence in depth: middleware blocks /ops, and every Ops action checks again. */
export async function requireOps() {
  const s = await openOps(cookies().get(OPS_COOKIE)?.value);
  if (!s) throw new HttpError(401, "Not signed in to Ops");
  return s;
}

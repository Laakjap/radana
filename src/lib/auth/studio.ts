// Studio logins (our own; clinics have no AALY credentials at all).
import { store } from "../store";
import type { Login, StudioLink } from "../types";
import { hashPassword, verifyPassword, passwordProblem } from "./password";
import { randomToken, sha256 } from "./crypto";
import { HttpError } from "./errors";

export const MAX_FAILED = 5; // BR-59
export const LOCK_MINUTES = 15;
export const SETUP_LINK_DAYS = 7; // BR-14
export const RESET_LINK_MINUTES = 60; // BR-60

const GENERIC = "That email and password don't match.";

export type SignInResult =
  | { ok: true; login: Login }
  | { ok: false; reason: "invalid" | "locked" | "disabled"; message: string };

export async function signIn(email: string, password: string, now = new Date()): Promise<SignInResult> {
  const login = await store.getLoginByEmail(email);
  if (!login) {
    await verifyPassword("", password); // keep timing similar for unknown emails
    return { ok: false, reason: "invalid", message: GENERIC };
  }
  if (login.status !== "active") return { ok: false, reason: "disabled", message: "This login is switched off. Contact Radana." };
  if (login.lockedUntil && new Date(login.lockedUntil) > now) {
    return { ok: false, reason: "locked", message: `Too many attempts. Try again after ${LOCK_MINUTES} minutes.` };
  }
  if (!(await verifyPassword(login.passwordHash, password))) {
    const n = await store.incrementFailedAttempts(login.id); // atomic
    if (n >= MAX_FAILED) {
      await store.updateLogin(login.id, { failedAttempts: 0, lockedUntil: new Date(now.getTime() + LOCK_MINUTES * 60_000).toISOString() });
      return { ok: false, reason: "locked", message: `Too many attempts. Try again after ${LOCK_MINUTES} minutes.` };
    }
    return { ok: false, reason: "invalid", message: GENERIC };
  }
  const updated = await store.updateLogin(login.id, { failedAttempts: 0, lockedUntil: null, lastSignInAt: now.toISOString() });
  return { ok: true, login: updated };
}

/** Creates a one-time link; earlier active links of the same purpose stop working (BR-15, BR-60). */
export async function issueLink(loginId: string, purpose: StudioLink["purpose"], now = new Date()) {
  await store.revokeLinks(loginId, purpose);
  const token = randomToken();
  const ms = purpose === "setup" ? SETUP_LINK_DAYS * 86_400_000 : RESET_LINK_MINUTES * 60_000;
  await store.createLink({
    loginId, tokenHash: sha256(token), purpose, status: "active", expiresAt: new Date(now.getTime() + ms).toISOString(), usedAt: null,
  });
  return token;
}

export async function checkLink(token: string, now = new Date()) {
  const link = token ? await store.getLinkByHash(sha256(token)) : null;
  if (!link || link.status !== "active" || new Date(link.expiresAt) <= now) return null;
  return link;
}

/** Uses a setup or reset link to set a password. Ends every existing session (sessionVersion bump). */
export async function setPasswordWithLink(token: string, newPassword: string, now = new Date()) {
  const problem = passwordProblem(newPassword);
  if (problem) throw new HttpError(422, problem);
  const link = await checkLink(token, now);
  if (!link) throw new HttpError(410, "This link has expired or was already used. Ask Radana for a new one.");
  if (!(await store.markLinkUsed(link.id))) throw new HttpError(410, "This link has expired or was already used. Ask Radana for a new one.");
  const login = await store.getLogin(link.loginId);
  if (!login) throw new HttpError(410, "This link has expired or was already used. Ask Radana for a new one.");
  return store.updateLogin(login.id, {
    passwordHash: await hashPassword(newPassword),
    failedAttempts: 0,
    lockedUntil: null,
    sessionVersion: login.sessionVersion + 1,
  });
}

export const normEmail = (e: string) => e.trim().toLowerCase();
export const emailOk = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

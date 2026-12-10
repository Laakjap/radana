// BR-44/BR-45: booking requests are erased 12 months after they arrive.
// AALY has no timers, so a daily Vercel Cron calls /api/cron/retention with CRON_SECRET.
import { store } from "./store";
import { audit, SYSTEM } from "./tenants";
import { safeEqual } from "./auth/crypto";

export const RETENTION_MONTHS = 12;
export const STALE_HOURS = 48;
const BATCH = 200;

export interface RetentionState { lastRunAt: string; erased: number; cutoff: string }

export function cutoffFor(now: Date) {
  const d = new Date(now);
  d.setMonth(d.getMonth() - RETENTION_MONTHS);
  return d.toISOString();
}

/** Erases every request received before the cutoff. Running it again the same day finds nothing left. */
export async function runRetention(now = new Date()) {
  const cutoff = cutoffFor(now);
  let erased = 0;
  for (let round = 0; round < 50; round++) {
    const batch = await store.listBookingsReceivedBefore(cutoff, BATCH);
    if (batch.length === 0) break;
    for (const b of batch) {
      await store.eraseBooking(b.id);
      erased++;
    }
    if (batch.length < BATCH) break;
  }
  // Rate-limit counters only matter for a day; the Postgres store keeps them in a table.
  const prune = (store as unknown as { pruneRateLimits?: (iso: string) => Promise<number> }).pruneRateLimits;
  if (typeof prune === "function") await prune(new Date(now.getTime() - 2 * 86_400_000).toISOString());
  const state: RetentionState = { lastRunAt: now.toISOString(), erased, cutoff };
  await store.setState("retention", state);
  if (erased > 0) await audit(null, SYSTEM, `Daily clean-up erased ${erased} booking request(s) older than ${RETENTION_MONTHS} months`);
  return state;
}

/** For Ops: when the clean-up last ran, and a warning when that was over 48 hours ago (BR-45). */
export async function cleanupHealth(now = new Date()) {
  const s = await store.getState<RetentionState>("retention");
  if (!s) return { state: null, warning: "The daily clean-up of old booking requests has never run." };
  const hours = (now.getTime() - new Date(s.lastRunAt).getTime()) / 3_600_000;
  return { state: s, warning: hours > STALE_HOURS ? `The daily clean-up last ran ${Math.floor(hours)} hours ago.` : null };
}

/** Only Vercel Cron (which sends CRON_SECRET) may run the clean-up. */
export function cronAuthorized(authHeader: string | null) {
  const secret = (process.env.CRON_SECRET || "").trim();
  if (secret.length < 16 || !authHeader) return false;
  return safeEqual(authHeader, `Bearer ${secret}`);
}

/** A test clock is accepted only outside Production (live clinics run on Supabase in Production). */
export const clockOverrideAllowed = () => process.env.VERCEL_ENV !== "production" && process.env.RADANA_LIVE !== "1";

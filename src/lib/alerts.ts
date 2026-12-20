// Error alerts for Ops: every unexpected server error is kept (last 50, error type and
// a short message only, never request data) and Ops gets an email at most once every
// 30 minutes while errors keep happening. Shown in Ops → Settings and the command centre.
import { store } from "./store";

export const ERRORS_KEY = "ops_errors";
const LAST_MAIL_KEY = "ops_errors_mailed_at";
const MAIL_GAP_MS = 30 * 60_000;

export interface ErrorEntry { at: string; where: string; message: string }

/** Strips anything that looks like an email, phone number or long token before keeping it. */
export function safeMessage(e: unknown) {
  const raw = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
  return raw.replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[email]").replace(/[A-Za-z0-9_-]{32,}/g, "[token]").replace(/\+?\d[\d\s-]{8,}\d/g, "[number]").slice(0, 200);
}

export async function reportError(where: string, e: unknown, now = new Date()) {
  try {
    const list = (await store.getState<ErrorEntry[]>(ERRORS_KEY)) ?? [];
    list.unshift({ at: now.toISOString(), where: where.slice(0, 80), message: safeMessage(e) });
    await store.setState(ERRORS_KEY, list.slice(0, 50));
    const to = process.env.OPS_EMAIL;
    const last = await store.getState<string>(LAST_MAIL_KEY);
    if (to && (!last || now.getTime() - new Date(last).getTime() > MAIL_GAP_MS)) {
      await store.setState(LAST_MAIL_KEY, now.toISOString());
      const recent = list.filter((x) => now.getTime() - new Date(x.at).getTime() < MAIL_GAP_MS);
      await store.sendEmail("ops_alert", to, { count: String(recent.length), summary: recent.slice(0, 10).map((x) => `${x.at.slice(11, 16)} UTC · ${x.where} · ${x.message}`).join("\n") });
    }
  } catch (inner) {
    console.error("Couldn't record an error alert", inner);
  }
}

export async function recentErrors(): Promise<ErrorEntry[]> {
  try { return (await store.getState<ErrorEntry[]>(ERRORS_KEY)) ?? []; } catch { return []; }
}

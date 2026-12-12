// System check for Ops: is the database fast, does it have every table and column this
// code expects, and are the keys set? Run it after every deploy and every SQL change.
import { store, chooseBackend } from "./store";

import { EXPECTED_TABLES, EXPECTED_COLUMNS, type Check } from "./health-schema";
export { EXPECTED_TABLES, EXPECTED_COLUMNS, type Check };

const KEYS: [string, boolean, string][] = [
  ["DATABASE_URL", true, "Database"], ["SESSION_SECRET", true, "Sign-in sessions"], ["IP_HASH_SALT", true, "Privacy of visitor addresses"],
  ["CRON_SECRET", true, "Nightly clean-up"], ["OPS_EMAIL", true, "Ops sign-in"], ["OPS_PASSWORD_HASH", true, "Ops sign-in"], ["OPS_TOTP_SECRET", true, "Ops sign-in"],
  ["ANTHROPIC_API_KEY", false, "Write with AI, AI notes, Build with AI, chatbot"], ["SARVAM_API_KEY", false, "AI notes (speech to text)"],
  ["SMTP_HOST", false, "Emails (ZeptoMail)"], ["SMTP_PASS", false, "Emails (ZeptoMail)"], ["BLOB_STORE_ID", false, "Photo uploads"],
];

export function keyChecks(env: Record<string, string | undefined> = process.env): Check[] {
  const out: Check[] = KEYS.map(([k, required, what]) => ({ name: k, ok: !!env[k]?.trim(), required, detail: env[k]?.trim() ? `Set · ${what}` : `Missing · ${what}` }));
  let backend = "";
  let err = "";
  try { backend = chooseBackend(env); } catch (e) { err = (e as Error).message; }
  const live = env.VERCEL_ENV === "production";
  out.unshift({ name: "Data store", ok: !err && (!live || backend === "supabase"), required: true, detail: err || (backend === "supabase" ? "Supabase (Mumbai)" : `${backend}${live ? " · production must use Supabase" : " (not production)"}`) });
  return out;
}

export async function runChecks(): Promise<{ checks: Check[]; ok: boolean; ms: number }> {
  const t0 = Date.now();
  const checks: Check[] = [];
  const db = store as unknown as { _health?: () => Promise<Check[]> };
  if (db._health) {
    try { checks.push(...(await db._health())); } catch (e) { checks.push({ name: "Database", ok: false, required: true, detail: `Can't reach it: ${(e as Error).message.slice(0, 200)}` }); }
  } else checks.push({ name: "Database", ok: true, required: true, detail: "In-memory store (development)" });
  checks.push(...keyChecks());
  // Every live clinic's Studio pages, run for real (read-only).
  try {
    const { clinicPageChecks } = await import("./clinic-check");
    checks.push(...(await clinicPageChecks()));
  } catch (e) { checks.push({ name: "Clinic pages", ok: false, required: true, detail: `Check couldn't run: ${(e as Error).message.slice(0, 200)}` }); }
  return { checks, ok: checks.every((c) => c.ok || !c.required), ms: Date.now() - t0 };
}

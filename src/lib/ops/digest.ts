// The morning email to Ops: the business in a few lines and today's to-do list.
// Clinic names and counts only (BR-50). Sent once a day from the nightly cron.
import { store } from "../store";
import { inr } from "../plans";
import { businessSummary } from "./metrics";

export const DIGEST_KEY = "ops_digest_day";

export async function digestText(now = new Date()) {
  const x = await businessSummary(now);
  const yesterday = (a: number[]) => a.at(-2) ?? 0; // the cron runs at 7:30 am India time
  const lines = [
    `MRR ${inr(x.mrrInr)} from ${x.clinics.approved} clinic(s) · ${x.clinics.live} website(s) live`,
    `Collected this month ${inr(x.collectedThisMonthInr)}${x.overdueInr ? ` · overdue ${inr(x.overdueInr)}/month` : ""}`,
    `Yesterday: ${yesterday(x.series.newClinics)} new clinic(s), ${yesterday(x.series.leads)} lead(s), ${yesterday(x.series.websiteRequests)} website booking request(s)`,
    "",
    x.attention.length ? `To do (${x.attention.length}):` : "Nothing needs you today.",
    ...x.attention.slice(0, 15).map((a) => `- ${a.text}`),
    x.attention.length > 15 ? `- and ${x.attention.length - 15} more in Ops` : "",
  ];
  return lines.filter((l, i) => l !== "" || i === 3).join("\n");
}

/** Sends the digest once per India day. Returns true if it sent. */
export async function sendDigest(now = new Date()) {
  const to = process.env.OPS_EMAIL;
  if (!to) return false;
  const day = new Date(now.getTime() + 330 * 60_000).toISOString().slice(0, 10);
  if ((await store.getState<string>(DIGEST_KEY)) === day) return false;
  await store.sendEmail("ops_digest", to, { date: new Date(`${day}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short" }), summary: await digestText(now) });
  await store.setState(DIGEST_KEY, day);
  return true;
}

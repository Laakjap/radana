// Clinic time is India Standard Time (UTC+05:30, no daylight saving).
const IST_MS = 330 * 60_000;

const pad = (n: number) => String(n).padStart(2, "0");

/** "YYYY-MM-DD" for the IST day containing `d`. */
export function istDate(d = new Date()) {
  const x = new Date(d.getTime() + IST_MS);
  return `${x.getUTCFullYear()}-${pad(x.getUTCMonth() + 1)}-${pad(x.getUTCDate())}`;
}

export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** ISO instant for an IST wall-clock date and "HH:MM". */
export function istToIso(date: string, hhmm: string) {
  if (!DATE_RE.test(date) || !TIME_RE.test(hhmm)) throw new Error("bad date or time");
  const [y, m, d] = date.split("-").map(Number);
  const [h, mi] = hhmm.split(":").map(Number);
  return new Date(Date.UTC(y, m - 1, d, h, mi) - IST_MS).toISOString();
}

/** The IST day as [from, to) ISO instants. */
export function dayRange(date: string) {
  const from = istToIso(date, "00:00");
  return { from, to: new Date(Date.parse(from) + 86_400_000).toISOString() };
}

/** IST date and "HH:MM" for an instant. */
export function istParts(iso: string) {
  const x = new Date(Date.parse(iso) + IST_MS);
  return { date: `${x.getUTCFullYear()}-${pad(x.getUTCMonth() + 1)}-${pad(x.getUTCDate())}`, time: `${pad(x.getUTCHours())}:${pad(x.getUTCMinutes())}` };
}

/** Minutes since IST midnight. */
export const istMinutes = (iso: string) => { const t = istParts(iso).time.split(":").map(Number); return t[0] * 60 + t[1]; };

export function addDays(date: string, n: number) {
  const [y, m, d] = date.split("-").map(Number);
  const x = new Date(Date.UTC(y, m - 1, d + n));
  return `${x.getUTCFullYear()}-${pad(x.getUTCMonth() + 1)}-${pad(x.getUTCDate())}`;
}

/** "Sat 12 Dec" */
export function dayLabel(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
}

/** "10:30" -> "10:30 am" */
export function clock(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${pad(m)} ${h < 12 ? "am" : "pm"}`;
}

/** "2026-12-20" → "20 Dec 2026" (India). */
export const niceDate = (ymd: string) => new Date(`${ymd}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

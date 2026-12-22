// Free start times on one day. The one place that works this out, for Ask Radana AI and the
// AI receptionist. A time is free when a chair is free and a doctor is free (or the named one).
import type { ClinicContext } from "../auth/clinic-scope";
import type { AppointmentStatus } from "./types";
import { dayView } from "./desk";
import { istDate, istParts } from "./time";

const BLOCKING: AppointmentStatus[] = ["booked", "checked_in", "in_chair"];
const STEP = 15;
const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

export type Sessions = [from: string, to: string][];
/** Used until a clinic's opening hours are stored as times rather than free text. */
export const WHOLE_DAY: Sessions = [["09:00", "21:00"]];

export interface FreeSlot { time: string; chairs: { id: string; name: string }[]; doctorLoginId: string | null }

export async function freeSlots(ctx: ClinicContext, date: unknown, opts: { minutes?: number; doctorLoginId?: string | null; sessions?: Sessions; now?: Date } = {}) {
  const now = opts.now ?? new Date();
  const len = opts.minutes ?? 30;
  const d = await dayView(ctx, date, now);
  const today = istDate(now);
  const nowMin = d.date < today ? Infinity : d.date === today ? toMin(istParts(now.toISOString()).time) : 0;
  const busy = d.appointments.filter((a) => BLOCKING.includes(a.status)).map((a) => ({ s: toMin(a.time), e: toMin(a.time) + a.minutes, chair: a.chairId, doc: a.doctorLoginId }));
  const free: FreeSlot[] = [];
  for (const [from, to] of opts.sessions ?? WHOLE_DAY) {
    for (let m = toMin(from); m + len <= toMin(to); m += STEP) {
      if (m < nowMin) continue;
      const at = busy.filter((b) => b.s < m + len && m < b.e);
      const chairs = d.chairs.filter((c) => !at.some((b) => b.chair === c.id));
      // A booking with no chair yet will still need one.
      if (chairs.length <= at.filter((b) => !b.chair).length) continue;
      const idle = d.doctors.filter((x) => !at.some((b) => b.doc === x.loginId));
      if (opts.doctorLoginId) {
        if (!idle.some((x) => x.loginId === opts.doctorLoginId)) continue;
      } else if (d.doctors.length && idle.length <= at.filter((b) => !b.doc).length) continue;
      free.push({ time: hhmm(m), chairs: chairs.map((c) => ({ id: c.id, name: c.name })), doctorLoginId: opts.doctorLoginId ?? idle[0]?.loginId ?? null });
    }
  }
  return { date: d.date, minutes: len, free };
}

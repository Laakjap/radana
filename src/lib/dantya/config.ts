// The AI receptionist's name and settings, in one place so the name is easy to change.
import type { Sessions } from "../clinic/slots";

export const DANTYA = { name: "Dantya", clinic: "Smile Care", hindi: { name: "दंत्या", clinic: "स्माइल केयर" } };
export type Lang = "en" | "hi";
export const LANGS: Lang[] = ["en", "hi"];

// The demo clinic's hours. Real clinics store hours as free text today, so this stays demo-only.
export const VISIT_MINUTES = 30;
export const DAYS_AHEAD = 30;
const WEEKDAY: Sessions = [["10:00", "13:30"], ["16:00", "20:30"]];
/** Opening hours for a date ("YYYY-MM-DD"); empty when closed (Sunday). */
export const sessionsOn = (date: string): Sessions => (new Date(`${date}T00:00:00Z`).getUTCDay() === 0 ? [] : WEEKDAY);

export const TURNS_PER_VISITOR = 150; // a day
export const TURNS_PER_DAY = 1500; // everyone together
export const BOOKINGS_PER_VISITOR = 10; // a day

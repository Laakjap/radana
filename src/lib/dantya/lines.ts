// Everything Dantya can say. Fixed lines, so it can never diagnose, suggest medicine or
// promise a time that our own code didn't check.
import { clock, istDate, addDays } from "../clinic/time";
import { DANTYA, type Lang } from "./config";

const utc = (d: string, o: Intl.DateTimeFormatOptions, loc: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString(loc, { ...o, timeZone: "UTC" });

const en = {
  greet: `Hello, this is ${DANTYA.name}, the AI receptionist at ${DANTYA.clinic}. I can book a visit for you. What is your name?`,
  askName: "What is the patient's name?",
  askPhone: "What is your 10-digit mobile number?",
  badPhone: "I didn't get a full mobile number. Please say all 10 digits.",
  askProblem: "What problem should the dentist look at?",
  askWhen: "Which day and time would you like?",
  day: (d: string, now: Date) => {
    const t = istDate(now), full = `${utc(d, { weekday: "long" }, "en-IN")} ${utc(d, { day: "numeric", month: "long" }, "en-IN")}`;
    return d === t ? `today, ${full}` : d === addDays(t, 1) ? `tomorrow, ${full}` : full;
  },
  time: clock,
  or: "or",
  offer: (day: string, times: string) => `I have ${day}, at ${times}. Which one suits you?`,
  notFree: "That time isn't free.",
  closed: "We're closed that day.",
  full: "There's nothing free then.",
  tooFar: "I can book up to 30 days ahead.",
  past: "That time has already passed.",
  none: "I can't find a free time in the next two weeks. Please call reception.",
  confirm: (b: { name: string; phone: string; problem: string; day: string; time: string }) => `Let me check. ${b.name}, mobile ${b.phone}, for ${b.problem}, ${b.day}, at ${b.time}. Shall I book it? Please say yes or no.`,
  yesOrNo: "I haven't booked it yet. Please say yes to book, or tell me what to change.",
  change: "No problem, nothing is booked. What should I change?",
  taken: "Sorry, someone just took that time.",
  booked: (name: string, day: string, time: string) => `Done, ${name}. You're booked for ${day}, at ${time}. See you then.`,
  medical: "I can't advise on that or on medicine. The dentist will check it at your visit.",
  offTopic: "I can only help with booking a visit.",
  urgent: "This sounds urgent, so I won't book a normal visit. Please call the clinic now. If breathing is hard or bleeding is heavy, call 108. I have alerted reception.",
  urgentName: "What is your name?",
  urgentPhone: "What is your mobile number, so they can call you back?",
  urgentDone: "Thank you, reception has your details. Please don't wait for them. Call the clinic now, or 108 if it is severe.",
  again: "Sorry, I didn't catch that.",
};
export type Lines = typeof en;
export const LINES: Record<Lang, Lines> = { en };

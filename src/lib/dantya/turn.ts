// One turn of the AI receptionist: the caller's words in, Dantya's words out. It knows nothing
// about microphones or phone lines, so a phone call can use it later exactly as the browser does.
// - Demo clinic only (demoDesk never returns a real clinic).
// - Offers only times freeSlots() says are free, repeats everything back, books only after a clear yes.
// - The full phone number stays in the caller's own browser (inside the signed state); the clinic
//   record keeps only its last 4 digits, because the demo is public and shared.
import { store } from "../store";
import { HttpError } from "../auth/errors";
import { visitorHash } from "../auth/crypto";
import { signPayload, readPayload } from "../ai/agent";
import { demoDesk } from "../demo-mode";
import { featureOn } from "../features";
import { book, setStatus } from "../clinic/desk";
import { freeSlots, type FreeSlot } from "../clinic/slots";
import { addDays, dayRange, istDate } from "../clinic/time";
import type { ClinicContext } from "../auth/clinic-scope";
import type { Appointment } from "../clinic/types";
import type { Actor } from "../tenants";
import { DAYS_AHEAD, LANGS, TURNS_PER_DAY, TURNS_PER_VISITOR, BOOKINGS_PER_VISITOR, VISIT_MINUTES, sessionsOn, type Lang } from "./config";
import { LINES } from "./lines";
import { takePhone } from "./phone-words";
import { understand, type Heard } from "./understand";
import { emergencyIn, flagUrgent } from "./urgent";

export interface Draft { name: string; phone: string; problem: string; problemSaid: string; date: string; time: string }
type Step = "collect" | "confirm" | "booked" | "urgent";
interface State { id: string; iat: number; step: Step; draft: Draft; offered: { date: string; time: string }[]; asked: string; sign?: string }
export interface Turn {
  say: string; step: Step; state: string;
  /** For the "Your booking" card. */
  details: { name: string; phone: string; problem: string; when: string };
  bookedDate: string | null;
}

const PURPOSE = "dantya";
const TTL_MS = 30 * 60_000;
const ACTOR: Actor = { type: "system", label: "AI receptionist" };
const EMPTY: Draft = { name: "", phone: "", problem: "", problemSaid: "", date: "", time: "" };
const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
const PART: Record<string, [number, number]> = { morning: [0, 720], afternoon: [720, 1020], evening: [1020, 1440] };
export const spacedPhone = (p: string) => p.replace(/^\+91(\d{5})(\d{5})$/, "$1 $2");

// Booking needs one of these, short and with nothing else in it.
const YES = /^(?:(?:yes|yeah|yep|yup|ya|sure|ok|okay|correct|right|confirm|confirmed|absolutely|perfect|please|do|book|it|that|is|that's|thats|go|ahead|fine|good|all|thank|thanks|you)\b[\s,.!']*)+$/i;
const YES_CORE = /\b(yes|yeah|yep|yup|ya|sure|ok|okay|correct|confirm|confirmed|absolutely|perfect|go ahead|book it|do it)\b/i;
// The same in Hindi, in either script. "नहीं", a time or any other word means it isn't a plain yes.
const set = (w: string) => new Set(w.normalize("NFC").split(" "));
const HAAN = set("हाँ हां हा जी बिल्कुल बिलकुल ठीक है सही कर दीजिए दीजिये दो दें करें करो बुक कीजिए कीजिये धन्यवाद शुक्रिया ओके यस प्लीज प्लीज़ कृपया haan han ha ji bilkul theek thik hai sahi kar do dijiye karo karen book please ok yes shukriya");
const HAAN_CORE = set("हाँ हां हा बिल्कुल बिलकुल ठीक सही ओके यस haan han bilkul theek thik sahi ok yes बुक");
export const isClearYes = (t: string) => {
  const s = t.trim();
  if (YES.test(s) && YES_CORE.test(s)) return true;
  const w = s.normalize("NFC").toLowerCase().split(/[\s,.!।]+/).filter(Boolean);
  return w.length > 0 && w.every((x) => HAAN.has(x)) && w.some((x) => HAAN_CORE.has(x));
};

async function slotsOn(ctx: ClinicContext, date: string, now: Date) {
  return (await freeSlots(ctx, date, { minutes: VISIT_MINUTES, sessions: sessionsOn(date), now })).free;
}

/** Up to three free times: nearest to the time asked for, or spread over the part of day. */
function choose(free: FreeSlot[], want: { time: string; part: string }) {
  if (want.time) {
    const w = toMin(want.time);
    return [...free].sort((a, b) => Math.abs(toMin(a.time) - w) - Math.abs(toMin(b.time) - w) || toMin(a.time) - toMin(b.time)).filter((_, i, all) => i === 0 || Math.abs(toMin(all[i].time) - toMin(all[0].time)) >= 30).slice(0, 2).sort((a, b) => toMin(a.time) - toMin(b.time));
  }
  const r = PART[want.part];
  const list = r ? free.filter((f) => toMin(f.time) >= r[0] && toMin(f.time) < r[1]) : free;
  if (list.length <= 3) return list;
  return [list[0], list[Math.floor(list.length / 2)], list[list.length - 1]];
}

const orList = (xs: string[], or: string) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} ${or} ${xs.at(-1)}`);

async function limits(ip: string, now: Date) {
  const day = now.toISOString().slice(0, 10);
  if ((await store.hit(`dantya:${visitorHash(ip)}:${day}`)) > TURNS_PER_VISITOR) throw new HttpError(429, "That's today's limit for this demo. Try again tomorrow.");
  if ((await store.hit(`dantya:all:${day}`)) > TURNS_PER_DAY) throw new HttpError(429, "The demo is busy today. Try again tomorrow.");
}

function pack(st: State, say: string, lang: Lang, now: Date, bookedDate: string | null = null): Turn {
  const L = LINES[lang], d = st.draft;
  return {
    say, step: st.step, bookedDate, state: signPayload(PURPOSE, { ...st, asked: say }),
    details: { name: d.name, phone: spacedPhone(d.phone), problem: d.problemSaid || d.problem, when: d.date && d.time ? `${L.day(d.date, now)}, ${L.time(d.time)}` : "" },
  };
}

export const langOf = (v: unknown): Lang => (LANGS.includes(v as Lang) ? (v as Lang) : "en");

/** Starts a conversation: Dantya says hello first and says it is an AI. */
export async function startTalk(langIn: unknown, ip: string, now = new Date()): Promise<Turn> {
  if (!(await featureOn("dantya_demo"))) throw new HttpError(404, "Not found.");
  await limits(ip, now);
  const lang = langOf(langIn);
  await demoDesk(now);
  const id = `${now.getTime().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
  return pack({ id, iat: now.getTime(), step: "collect", draft: { ...EMPTY }, offered: [], asked: "" }, LINES[lang].greet, lang, now);
}

export async function takeTurn(input: { state?: unknown; text?: unknown; lang?: unknown }, ip: string, now = new Date()): Promise<Turn> {
  if (!(await featureOn("dantya_demo"))) throw new HttpError(404, "Not found.");
  const st = readPayload<State>(PURPOSE, String(input.state ?? ""));
  if (now.getTime() - st.iat > TTL_MS) throw new HttpError(410, "This conversation has timed out. Please start again.");
  const said = String(input.text ?? "").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim().slice(0, 400).normalize("NFC");
  if (!said) throw new HttpError(422, "I didn't hear anything. Please try again.");
  await limits(ip, now);
  const lang = langOf(input.lang), L = LINES[lang];
  if (st.step === "booked") return pack(st, L.booked(st.draft.name, L.day(st.draft.date, now), L.time(st.draft.time)), lang, now, st.draft.date);

  const ctx = await demoDesk(now);
  const d = st.draft;
  // Before anything else, and without waiting for the AI: reception must know even if the AI is down.
  const sign = st.step === "urgent" ? "" : emergencyIn(said);
  if (sign) return urgent(ctx, st, sign, takePhone(said).phone, lang, now);
  if (st.step === "confirm" && isClearYes(said)) return finish(ctx, st, lang, ip, now);

  const { text, phone, partial } = takePhone(said);
  if (st.step === "urgent" && phone) return urgent(ctx, st, st.sign!, phone, lang, now);
  const h = await understand(text, { asked: st.asked, draft: d, offered: st.offered.map((o) => `${o.date} ${o.time}`) }, now);

  // Take in what was said. Anything new cancels an earlier "shall I book it?".
  if (h.name) d.name = h.name;
  if (phone) d.phone = phone;
  if (st.step === "urgent" || h.urgent) return urgent(ctx, st, st.sign || h.problem || "Urgent problem", phone, lang, now);
  if (h.problem) { d.problem = h.problem; d.problemSaid = h.problemSaid; }
  if (h.answer === "yes" && st.offered.length === 1 && !h.date && !h.time && !h.part) Object.assign(h, st.offered[0]);
  const changed = !!(h.name || phone || h.problem || h.date || h.time || h.part);
  const lead: string[] = [];
  if (h.asksMedical) lead.push(L.medical);
  else if (h.offTopic && !changed) lead.push(L.offTopic);

  if (st.step === "confirm" && !changed) {
    if (h.answer === "no") { st.step = "collect"; return pack(st, [...lead, L.change].join(" "), lang, now); }
    return pack(st, [...lead, L.yesOrNo].join(" "), lang, now);
  }
  st.step = "collect";
  if (h.date || h.time || h.part) lead.push(...(await pickTime(ctx, st, h, lang, now)));

  const heardNothing = !changed && !partial && !lead.length && !h.answer;
  if (heardNothing) lead.push(L.again);
  return pack(st, [...lead, await nextLine(ctx, st, partial, lang, now)].filter(Boolean).join(" "), lang, now);
}

/** An emergency: alert reception, send the caller to a phone, and book nothing. */
async function urgent(ctx: ClinicContext, st: State, sign: string, phone: string | null, lang: Lang, now: Date): Promise<Turn> {
  const L = LINES[lang], d = st.draft, first = st.step !== "urgent";
  if (phone) d.phone = phone;
  d.date = d.time = "";
  st.offered = [];
  st.step = "urgent";
  st.sign = sign;
  await flagUrgent(ctx.tenant.id, { id: st.id, sign, name: d.name, phoneEnds: d.phone.slice(-4) }, ACTOR, now);
  const next = !d.phone ? L.urgentPhone : !d.name ? L.urgentName : first ? "" : L.urgentDone;
  return pack(st, [first && L.urgent, next].filter(Boolean).join(" "), lang, now);
}

/** Works out the time asked for. Sets it only when it is really free; otherwise offers free ones. */
async function pickTime(ctx: ClinicContext, st: State, h: Heard, lang: Lang, now: Date): Promise<string[]> {
  const L = LINES[lang], d = st.draft, today = istDate(now);
  // "5 pm" on its own means the day already being talked about.
  const asked = h.date || d.date || st.offered[0]?.date || today;
  d.date = d.time = "";
  const why: string[] = [];
  let from = asked;
  if (asked < today) { why.push(L.past); from = today; }
  else if (asked > addDays(today, DAYS_AHEAD)) { why.push(L.tooFar); from = today; }
  else if (h.time) {
    const hit = (await slotsOn(ctx, asked, now)).some((f) => f.time === h.time);
    if (hit) { d.date = asked; d.time = h.time; st.offered = []; return []; }
    const passed = asked === today && toMin(h.time) <= toMin(new Date(now.getTime() + 330 * 60_000).toISOString().slice(11, 16));
    why.push(!sessionsOn(asked).length ? L.closed : passed ? L.past : L.notFree);
  } else if (!sessionsOn(asked).length) why.push(L.closed);
  if (!(await offerFrom(ctx, st, from, { time: h.time, part: h.part }, now)) ) return [...why, L.none];
  if (!why.length && st.offered[0].date !== asked && h.date) why.push(L.full);
  return why;
}

/** Fills st.offered with free times from the first day that has any. */
async function offerFrom(ctx: ClinicContext, st: State, from: string, want: { time: string; part: string }, now: Date) {
  st.offered = [];
  for (let i = 0; i < 14; i++) {
    const date = addDays(from, i);
    if (!sessionsOn(date).length) continue;
    const picks = choose(await slotsOn(ctx, date, now), want);
    if (picks.length) { st.offered = picks.map((p) => ({ date, time: p.time })); return true; }
  }
  return false;
}

async function nextLine(ctx: ClinicContext, st: State, badPhone: boolean, lang: Lang, now: Date): Promise<string> {
  const L = LINES[lang], d = st.draft;
  if (badPhone && !d.phone) return L.badPhone;
  if (!d.name) return L.askName;
  if (!d.phone) return L.askPhone;
  if (!d.problem) return L.askProblem;
  if (!d.date || !d.time) {
    if (!st.offered.length) return L.askWhen;
    return L.offer(L.day(st.offered[0].date, now), orList(st.offered.map((o) => L.time(o.time)), L.or));
  }
  // The conversation may have moved on since the time was picked.
  if (!(await slotsOn(ctx, d.date, now)).some((f) => f.time === d.time)) return retry(ctx, st, lang, now);
  st.step = "confirm";
  return L.confirm({ name: d.name, phone: spacedPhone(d.phone), problem: d.problemSaid, day: L.day(d.date, now), time: L.time(d.time) });
}

/** The chosen time has gone: say so and offer others near it. */
async function retry(ctx: ClinicContext, st: State, lang: Lang, now: Date) {
  const L = LINES[lang], { date, time } = st.draft;
  st.draft.date = st.draft.time = "";
  st.step = "collect";
  if (!(await offerFrom(ctx, st, date, { time, part: "" }, now))) return `${L.taken} ${L.none}`;
  return `${L.taken} ${L.offer(L.day(st.offered[0].date, now), orList(st.offered.map((o) => L.time(o.time)), L.or))}`;
}

const overlaps = (a: Appointment, b: Appointment) => Date.parse(a.start) < Date.parse(b.start) + b.minutes * 60_000 && Date.parse(b.start) < Date.parse(a.start) + a.minutes * 60_000;

/** Books, after a clear yes to the details just repeated back. */
async function finish(ctx: ClinicContext, st: State, lang: Lang, ip: string, now: Date): Promise<Turn> {
  const L = LINES[lang], d = st.draft, day = now.toISOString().slice(0, 10);
  const free = (await slotsOn(ctx, d.date, now)).find((f) => f.time === d.time);
  if (!free) return pack(st, await retry(ctx, st, lang, now), lang, now);
  if ((await store.hit(`dantya:book:${visitorHash(ip)}:${day}`)) > BOOKINGS_PER_VISITOR) throw new HttpError(429, "That's today's limit for demo bookings. Try again tomorrow.");
  // The same "yes" sent twice books once: each conversation can book each time once.
  if ((await store.hit(`dantya:yes:${st.id}:${d.date}:${d.time}`)) > 1) throw new HttpError(409, "That yes already went through. Check reception's Today screen, or start again.");
  let a: Appointment;
  try {
    a = await book(ctx, {
      date: d.date, time: d.time, minutes: VISIT_MINUTES, chairId: free.chairs[0].id, doctorLoginId: free.doctorLoginId,
      reason: `${d.problem} · phone ends ${d.phone.slice(-4)}`, source: "ai_call", actor: ACTOR, patient: { name: d.name },
    });
  } catch (e) {
    if (e instanceof HttpError && e.status === 422) return pack(st, await retry(ctx, st, lang, now), lang, now);
    throw e;
  }
  // Two people can say yes in the same instant. The earlier booking keeps the time.
  const { from, to } = dayRange(d.date);
  const beaten = (await store.clinic.listAppointments(ctx.tenant.id, from, to)).some((b) =>
    b.id !== a.id && ["booked", "checked_in", "in_chair"].includes(b.status) && overlaps(a, b) &&
    (b.chairId === a.chairId || (!!a.doctorLoginId && b.doctorLoginId === a.doctorLoginId)) &&
    (b.createdAt < a.createdAt || (b.createdAt === a.createdAt && b.id < a.id)));
  if (beaten) {
    await setStatus(ctx, a.id, "cancelled", now);
    return pack(st, await retry(ctx, st, lang, now), lang, now);
  }
  st.step = "booked";
  return pack(st, L.booked(d.name, L.day(d.date, now), L.time(d.time)), lang, now, d.date);
}

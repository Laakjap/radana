// Clinic AI: "Ask Radana AI" inside Studio, for the owner and reception (Advanced plan).
// "Who's waiting?", "book P-0012 tomorrow 11am with Dr Arjun", "what did we collect today?".
//
// Patient privacy, the same rule as AI notes: no patient name or phone is sent to the AI.
// - Tools give patients by code only (P-0012), never name, phone or medical alerts.
// - Names typed in a question are swapped for codes on our server before Claude sees them.
// - Codes in Claude's reply are turned back into "Name (P-0012)" on our server, for the
//   clinic's own screen only.
// - New patients are added at the Reception desk, never through the AI.
// Changes come back as cards; nothing happens until the person clicks Confirm, and each
// change runs as them (their role rules and the activity log apply as usual).
import { store } from "../store";
import { HttpError } from "../auth/errors";
import type { ClinicContext } from "../auth/clinic-scope";
import { can, requireTool } from "./access";
import { PLANS } from "../plans";
import { book, setStatus, reschedule, acceptRequest, closeRequest, dayView, openRequests, STATUS_LABEL } from "./desk";
import { moneyDay } from "./billing";
import { ownerSummary } from "./owner";
import { treatingDoctors } from "./staff";
import { istDate, istParts } from "./time";
import { anthropicModel, modelOr, runAgent, toMessages, toolFail, signPayload, readPayload, ToolError, type ToolDef, type Proposal } from "../ai/agent";
import type { AppointmentStatus, Patient } from "./types";

export const CLINIC_AI_PER_DAY = 200;
const TTL_MS = 15 * 60_000;
const model = anthropicModel("ANTHROPIC_CLINIC_MODEL", "claude-sonnet-5-5", "Radana AI isn't switched on yet. Ask Radana to turn it on.");

/** Clinic AI comes with the plans that include AI (Advanced, and the earlier Growth/Website plans with AI notes). */
export const hasClinicAi = (plan: string) => (PLANS[plan as keyof typeof PLANS]?.aiNotes ?? 0) > 0;

export function requireClinicAi(ctx: ClinicContext) {
  requireTool(ctx);
  if (!can(ctx.membership.role, "desk")) throw new HttpError(403, "Radana AI is for the owner and reception.");
  if (!hasClinicAi(ctx.tenant.plan)) throw new HttpError(403, "Radana AI comes with the Advanced plan.");
}

// ---------- Names out, names back ----------

const STOP = new Set("the a an and or but for with from that this what when where which who whom whose why how is are was were be been am do does did have has had will would can could should may might must shall to of in on at by about into over after before under again then once here there all any both each few more most other some such no nor not only own same so than too very just also today tomorrow yesterday patient patients appointment appointments book booked booking chair doctor dr please show tell give list find need wants want time morning evening afternoon week month bill bills paid due collect collected money visit visits reception desk clinic cancel move reschedule arrived waiting".split(" "));

/** Swaps patient names in a question for their codes (P-0012), using this clinic's patients only. */
export async function scrubNames(ctx: ClinicContext, text: string): Promise<string> {
  const words = Array.from(new Set((text.match(/[A-Za-z][A-Za-z.'-]{2,}/g) ?? []).map((w) => w.replace(/[.'-]+$/, "")).filter((w) => w.length >= 3 && !STOP.has(w.toLowerCase())))).slice(0, 12);
  if (!words.length) return text;
  const hits = new Map<string, Patient>();
  for (const w of words) for (const p of await store.clinic.searchPatients(ctx.tenant.id, w)) hits.set(p.id, p);
  const patients = Array.from(hits.values());
  let out = text;
  // Full names first (longest first), then single name words that match a patient's name word exactly.
  for (const p of patients.sort((a, b) => b.name.length - a.name.length)) {
    if (p.name.trim().split(/\s+/).length < 2) continue;
    const re = new RegExp(`\\b${p.name.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+")}\\b`, "gi");
    out = out.replace(re, p.code);
  }
  for (const w of words) {
    const lw = w.toLowerCase();
    const same = patients.filter((p) => p.name.toLowerCase().split(/\s+/).includes(lw));
    if (!same.length) continue;
    const label = same.length === 1 ? same[0].code : `one of ${same.slice(0, 6).map((p) => p.code).join("/")}`;
    out = out.replace(new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "gi"), label);
  }
  return out;
}

/** Turns codes back into "Name (P-0012)" for the clinic's own screen. */
export async function revealCodes(ctx: ClinicContext, text: string): Promise<string> {
  const codes = Array.from(new Set(text.match(/\bP-\d{4,}\b/g) ?? [])).slice(0, 40);
  let out = text;
  for (const c of codes) {
    const p = (await store.clinic.searchPatients(ctx.tenant.id, c)).find((x) => x.code === c);
    if (p) out = out.replace(new RegExp(`(?<![\\w(])${c}\\b(?!\\))`, "g"), `${p.name} (${c})`);
  }
  return out;
}

// ---------- Tools ----------

const o = (props: Record<string, unknown>, required: string[] = []) => ({ type: "object", properties: props, required });
const DATE = { type: "string", description: "YYYY-MM-DD (India date). Leave out for today." };
const TIME = { type: "string", description: "HH:MM, 24-hour, India time" };

const READ: ToolDef[] = [
  { name: "day_schedule", description: "Appointments for one day: id, time, length, chair, doctor, patient code, status, reason, source.", input_schema: o({ date: DATE }) },
  { name: "free_slots", description: "Free start times on a day for a visit of a given length (a chair free, and the doctor free if named). Clinic day 09:00–21:00.", input_schema: o({ date: DATE, minutes: { type: "number" }, doctor: { type: "string" } }) },
  { name: "website_requests", description: "Open booking requests from the website or AI calls: id, when received, what they need, preferred time, and the patient code if the phone matches an existing patient.", input_schema: o({}) },
  { name: "money", description: "Money for a day: collected (by UPI, card, cash), bills made, and all unpaid dues by patient code.", input_schema: o({ date: DATE }) },
  { name: "clinic_summary", description: "Owner only. Collected, billed, dues, patients seen, new patients, no-shows, walk-ins, by doctor, by source, usage.", input_schema: o({ period: { type: "string", enum: ["today", "week", "month"] } }) },
  { name: "patient", description: "One patient by code: age, gender, first visit, past and upcoming appointments, dues. No name, phone or notes.", input_schema: o({ code: { type: "string" } }, ["code"]) },
  { name: "team", description: "Doctors and chairs.", input_schema: o({}) },
];
const WRITE: ToolDef[] = [
  { name: "book_appointment", description: "Book an existing patient (by code). New patients are added at the Reception desk.", input_schema: o({ patient_code: { type: "string" }, date: DATE, time: TIME, minutes: { type: "number" }, chair: { type: "string" }, doctor: { type: "string" }, reason: { type: "string" } }, ["patient_code", "date", "time"]) },
  { name: "accept_request", description: "Put a website or AI-call request on the calendar.", input_schema: o({ request_id: { type: "string" }, date: DATE, time: TIME, minutes: { type: "number" }, chair: { type: "string" }, doctor: { type: "string" } }, ["request_id", "date", "time"]) },
  { name: "set_status", description: "Mark an appointment arrived (checked_in), no-show, or cancelled.", input_schema: o({ appointment_id: { type: "string" }, status: { type: "string", enum: ["checked_in", "no_show", "cancelled"] } }, ["appointment_id", "status"]) },
  { name: "reschedule", description: "Move an appointment to another date and time.", input_schema: o({ appointment_id: { type: "string" }, date: DATE, time: TIME }, ["appointment_id", "date", "time"]) },
  { name: "close_request", description: "Close a website request without booking (e.g. they changed their mind).", input_schema: o({ request_id: { type: "string" } }, ["request_id"]) },
];
const WRITE_NAMES = WRITE.map((t) => t.name);

const DAY_START = 9 * 60, DAY_END = 21 * 60;
const toMin = (t: string) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const BLOCKING: AppointmentStatus[] = ["booked", "checked_in", "in_chair"];

async function resolveRefs(ctx: ClinicContext, i: Record<string, unknown>) {
  const [chairs, doctors] = await Promise.all([store.clinic.listChairs(ctx.tenant.id), treatingDoctors(ctx)]);
  const find = <T extends { name: string }>(list: T[], q: unknown, what: string) => {
    const s = String(q ?? "").trim().toLowerCase().replace(/^dr\.?\s*/, "");
    if (!s) return null;
    const hit = list.filter((x) => x.name.toLowerCase().replace(/^dr\.?\s*/, "").includes(s));
    if (hit.length !== 1) toolFail(hit.length ? `"${q}" matches more than one ${what}.` : `No ${what} called "${q}". Options: ${list.map((x) => x.name).join(", ")}.`);
    return hit[0];
  };
  const chair = find(chairs.filter((c) => c.active), i.chair, "chair");
  const doctor = find(doctors, i.doctor, "doctor");
  return { chairId: chair ? (chair as { id: string }).id : null, doctorLoginId: doctor ? doctor.loginId : null, chairName: chair?.name, doctorName: doctor?.name };
}

async function byCode(ctx: ClinicContext, code: unknown) {
  const c = String(code ?? "").trim().toUpperCase();
  if (!/^P-?\d+$/.test(c)) toolFail("Give the patient's code, like P-0012. New patients are added at the Reception desk.");
  const norm = `P-${c.replace(/\D/g, "").padStart(4, "0")}`;
  const p = (await store.clinic.searchPatients(ctx.tenant.id, norm)).find((x) => x.code === norm);
  return p ?? toolFail(`No patient ${norm} in this clinic.`);
}

const rupees = (paise: number) => Math.round(paise / 100);

async function readTool(ctx: ClinicContext, name: string, i: Record<string, unknown>, now: Date): Promise<unknown> {
  switch (name) {
    case "day_schedule": {
      const d = await dayView(ctx, i.date, now);
      const chair = (id: string | null) => d.chairs.find((c) => c.id === id)?.name ?? null;
      const doc = (id: string | null) => d.doctors.find((x) => x.loginId === id)?.name ?? "any doctor";
      return { date: d.date, appointments: d.appointments.map((a) => ({ id: a.id, time: a.time, minutes: a.minutes, chair: chair(a.chairId), doctor: doc(a.doctorLoginId), patient: a.patient?.code ?? null, status: STATUS_LABEL[a.status], reason: a.reason, source: a.source })) };
    }
    case "free_slots": {
      const d = await dayView(ctx, i.date, now);
      const len = Math.min(Math.max(Number(i.minutes) || 30, 10), 240);
      const { doctorLoginId } = await resolveRefs(ctx, { doctor: i.doctor });
      const busy = d.appointments.filter((a) => BLOCKING.includes(a.status)).map((a) => ({ s: toMin(a.time), e: toMin(a.time) + a.minutes, chair: a.chairId, doc: a.doctorLoginId }));
      const nowMin = d.date === istDate(now) ? toMin(istParts(now.toISOString()).time) : 0;
      const free: { time: string; chairs: string[] }[] = [];
      for (let m = DAY_START; m + len <= DAY_END && free.length < 16; m += 15) {
        if (m < nowMin) continue;
        const clash = (b: { s: number; e: number }) => b.s < m + len && m < b.e;
        if (doctorLoginId && busy.some((b) => b.doc === doctorLoginId && clash(b))) continue;
        const chairs = d.chairs.filter((c) => !busy.some((b) => b.chair === c.id && clash(b))).map((c) => c.name);
        if (chairs.length) free.push({ time: hhmm(m), chairs });
      }
      return { date: d.date, minutes: len, free };
    }
    case "website_requests": {
      const list = await openRequests(ctx);
      const out = [];
      for (const b of list) {
        const same = await store.clinic.findPatientsByPhone(ctx.tenant.id, b.phone);
        out.push({ id: b.id, received: b.receivedAt, need: b.need, preferredTime: b.preferredTime, status: b.status, source: b.source, existingPatient: same.length === 1 ? same[0].code : null });
      }
      return out;
    }
    case "money": {
      const m = await moneyDay(ctx, typeof i.date === "string" ? i.date : undefined, now);
      return {
        date: m.date, collectedInr: rupees(m.collectedPaise), byMethodInr: Object.fromEntries(Object.entries(m.byMethod).map(([k, v]) => [k, rupees(v)])),
        bills: m.bills.map((b) => ({ number: b.number, patient: b.patient?.code ?? null, totalInr: rupees(b.totalPaise), paidInr: rupees(b.paidPaise), status: b.status })),
        dues: m.dues.map((b) => ({ bill: b.number, patient: b.patient?.code ?? null, dueInr: rupees(b.duePaise), since: b.createdAt.slice(0, 10) })),
      };
    }
    case "clinic_summary": {
      const s = await ownerSummary(ctx, i.period, now);
      return { ...s, collectedInr: rupees(s.collectedPaise), billedInr: rupees(s.billedPaise), dueInr: rupees(s.duePaise), byDoctor: s.byDoctor.map((x) => ({ ...x, billedInr: rupees(x.billedPaise) })), activity: s.activity.slice(0, 8) };
    }
    case "patient": {
      if (!can(ctx.membership.role, "patients")) toolFail("Your login can't open patient records.");
      const p = await byCode(ctx, i.code);
      const [appts, bills] = await Promise.all([store.clinic.listPatientAppointments(p.id), store.clinic.listPatientInvoices(p.id)]);
      const today = now.toISOString();
      return {
        code: p.code, age: p.birthYear ? Number(istDate(now).slice(0, 4)) - p.birthYear : null, gender: p.gender, firstVisit: p.createdAt.slice(0, 10),
        upcoming: appts.filter((a) => a.start >= today && BLOCKING.includes(a.status)).map((a) => ({ id: a.id, when: `${istParts(a.start).date} ${istParts(a.start).time}`, reason: a.reason })),
        past: appts.filter((a) => a.start < today).slice(-8).map((a) => ({ when: istParts(a.start).date, status: STATUS_LABEL[a.status], reason: a.reason })),
        dueInr: rupees(bills.filter((b) => b.status === "open").reduce((s, b) => s + b.totalPaise - b.paidPaise, 0)),
      };
    }
    case "team": {
      const [chairs, doctors] = await Promise.all([store.clinic.listChairs(ctx.tenant.id), treatingDoctors(ctx)]);
      return { doctors: doctors.map((d) => d.name), chairs: chairs.filter((c) => c.active).map((c) => c.name) };
    }
  }
  return toolFail(`Unknown tool ${name}.`);
}

async function describe(ctx: ClinicContext, name: string, i: Record<string, unknown>) {
  const when = `${String(i.date ?? istDate())} ${String(i.time ?? "")}`.trim();
  const refs = name === "book_appointment" || name === "accept_request" ? await resolveRefs(ctx, i) : null;
  const extra = refs ? [refs.doctorName && `with ${refs.doctorName}`, refs.chairName && `in ${refs.chairName}`, i.minutes && `${Number(i.minutes)} min`].filter(Boolean).join(", ") : "";
  switch (name) {
    case "book_appointment": { const p = await byCode(ctx, i.patient_code); return `Book ${p.code} on ${when}${extra ? `, ${extra}` : ""}${i.reason ? ` for ${String(i.reason).slice(0, 60)}` : ""}`; }
    case "accept_request": { const b = await store.getBooking(String(i.request_id)); if (!b || b.tenantId !== ctx.tenant.id) toolFail("No such request."); return `Put the website request (${b!.need || "visit"}) on ${when}${extra ? `, ${extra}` : ""}`; }
    case "set_status": { const a = await store.clinic.getAppointment(String(i.appointment_id)); if (!a || a.tenantId !== ctx.tenant.id) toolFail("No such appointment."); const p = await store.clinic.getPatient(a!.patientId); return `Mark ${p?.code ?? "the appointment"} at ${istParts(a!.start).time} as ${STATUS_LABEL[String(i.status) as AppointmentStatus] ?? i.status}`; }
    case "reschedule": { const a = await store.clinic.getAppointment(String(i.appointment_id)); if (!a || a.tenantId !== ctx.tenant.id) toolFail("No such appointment."); const p = await store.clinic.getPatient(a!.patientId); return `Move ${p?.code ?? "the appointment"} from ${istParts(a!.start).date} ${istParts(a!.start).time} to ${when}`; }
    case "close_request": return "Close this website request without booking";
  }
  return name;
}

function system(ctx: ClinicContext, now: Date) {
  const owner = ctx.membership.role === "owner";
  return `You are Radana AI, the assistant inside ${ctx.tenant.brandName}'s clinic software (an Indian dental clinic). You are helping the ${owner ? "owner" : "receptionist"}.
Today is ${istDate(now)}, India time ${istParts(now.toISOString()).time}.

Rules:
- Patients appear only as codes like P-0012. Never ask for or write a patient's name, phone, health details or notes. Refer to patients by code; the screen shows their names.
- New patients are added at the Reception desk (the "Book" or "Walk-in" button); you can book only existing patients by code, or accept a website request.
- Look things up with tools before answering; never guess times, amounts or counts.
- To change anything, call the change tool. It does NOT happen yet: the user sees a card and clicks Confirm. Say in one line what will happen when they confirm.
- Before booking, check free_slots. If something is unclear (which doctor, which chair, which patient of several), ask.
- No medical advice. ${owner ? "" : "Money totals for the whole clinic are for the owner; you can show today's money and dues."}
- Short, plain English; amounts in ₹ with Indian commas; times like 10:30 am. No emojis.`;
}

export interface ClinicChatOut { reply: string; proposals: Proposal[]; looked: string[] }

export async function clinicChat(ctx: ClinicContext, turnsIn: unknown, now = new Date()): Promise<ClinicChatOut> {
  requireClinicAi(ctx);
  const messages = toMessages(turnsIn);
  // Names out: every user turn, before anything leaves our server.
  for (const m of messages) if (m.role === "user" && typeof m.content === "string") m.content = await scrubNames(ctx, m.content);
  if ((await store.hit(`clinicai:${ctx.tenant.id}:${istDate(now)}`)) > CLINIC_AI_PER_DAY) throw new HttpError(429, "That's Radana AI's limit for today.");
  const tools = ctx.membership.role === "owner" ? [...READ, ...WRITE] : [...READ.filter((t) => t.name !== "clinic_summary"), ...WRITE];
  const out = await runAgent({
    model: modelOr(model), system: system(ctx, now), messages, tools, writeTools: WRITE_NAMES, now,
    readTool: (n, i) => readTool(ctx, n, i, now),
    describeWrite: (n, i) => describe(ctx, n, i),
    sign: (tool, input, n) => signPayload("clinicai", { t: ctx.tenant.id, l: ctx.login.id, tool, input, exp: now.getTime() + TTL_MS, n }),
  });
  // Names back, for this clinic's own screen.
  return {
    reply: await revealCodes(ctx, out.reply),
    looked: out.looked,
    proposals: await Promise.all(out.proposals.map(async (p) => ({ ...p, summary: await revealCodes(ctx, p.summary) }))),
  };
}

export async function confirmClinicChange(ctx: ClinicContext, token: unknown, now = new Date()) {
  requireClinicAi(ctx);
  const p = readPayload<{ t: string; l: string; tool: string; input: Record<string, unknown>; exp: number; n: string }>("clinicai", String(token ?? ""));
  if (p.t !== ctx.tenant.id || p.l !== ctx.login.id) throw new HttpError(403, "That change was proposed to someone else.");
  if (now.getTime() > p.exp) throw new HttpError(410, "This proposal expired. Ask again.");
  if (!WRITE_NAMES.includes(p.tool)) throw new HttpError(400, "That change can't be confirmed.");
  if ((await store.hit(`clinicai-confirm:${p.n}`)) > 1) throw new HttpError(409, "This change was already done.");
  const i = p.input;
  try {
    switch (p.tool) {
      case "book_appointment": {
        const pt = await byCode(ctx, i.patient_code);
        const r = await resolveRefs(ctx, i);
        const a = await book(ctx, { patientId: pt.id, date: i.date ?? istDate(now), time: i.time, minutes: i.minutes ?? 30, chairId: r.chairId, doctorLoginId: r.doctorLoginId, reason: i.reason });
        return revealCodes(ctx, `Booked ${pt.code} on ${istParts(a.start).date} at ${istParts(a.start).time}.`);
      }
      case "accept_request": {
        const r = await resolveRefs(ctx, i);
        const a = await acceptRequest(ctx, String(i.request_id), { date: i.date ?? istDate(now), time: i.time, minutes: i.minutes ?? 30, chairId: r.chairId, doctorLoginId: r.doctorLoginId });
        const pt = await store.clinic.getPatient(a.patientId);
        return revealCodes(ctx, `Booked ${pt?.code ?? "the patient"} on ${istParts(a.start).date} at ${istParts(a.start).time}. Send them the WhatsApp confirmation from the Reception desk.`);
      }
      case "set_status": {
        const a = await setStatus(ctx, String(i.appointment_id), i.status, now);
        return `Marked ${STATUS_LABEL[a.status]}.`;
      }
      case "reschedule": {
        const a = await reschedule(ctx, String(i.appointment_id), { date: i.date, time: i.time });
        return `Moved to ${istParts(a.start).date} at ${istParts(a.start).time}.`;
      }
      case "close_request":
        await closeRequest(ctx, String(i.request_id));
        return "Request closed.";
    }
  } catch (e) {
    if (e instanceof ToolError) throw new HttpError(422, e.message);
    throw e;
  }
  throw new HttpError(400, "That change can't be confirmed.");
}

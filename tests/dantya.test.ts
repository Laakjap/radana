// The AI receptionist: only free slots, repeats back, books after a clear yes, demo clinic only.
import { describe, it, expect, afterEach } from "vitest";
import { freshStore, approvedClinic, cookieFor, inspectStore } from "./helpers";
import { ensureDemo } from "@/lib/demo-mode";
import { store } from "@/lib/store";
import { withClinic } from "@/lib/auth/clinic-scope";
import { book, dayView } from "@/lib/clinic/desk";
import { setAgentModel } from "@/lib/ai/agent";
import { setFeature } from "@/lib/features";
import { startTalk, takeTurn, isClearYes, type Turn } from "@/lib/dantya/turn";
import { takePhone } from "@/lib/dantya/phone-words";
import { emergencyIn, openUrgent, closeUrgent } from "@/lib/dantya/urgent";

freshStore();
afterEach(() => setAgentModel(null));
const NOW = new Date("2026-12-22T05:00:00Z"); // Tue 10:30 am IST
const WED = "2026-12-23";

/** Scripted understanding: the form Claude would fill in, by what the caller said. */
let sent: string[] = [];
function script(map: Record<string, object>) {
  sent = [];
  setAgentModel(async ({ messages }) => {
    const c = String(messages[0].content);
    sent.push(c);
    const said = c.match(/<caller>(.*)<\/caller>/)![1];
    const key = Object.keys(map).find((k) => said.includes(k));
    return { content: [{ type: "text", text: JSON.stringify(key ? map[key] : {}) }], stop_reason: "end_turn" };
  });
}
const FORM = {
  "Riya": { name: "Riya Sample" }, "phone number": {}, "hurts": { problem: "tooth pain", problem_said: "tooth pain" },
  "tomorrow at 4:30": { date: WED, time: "16:30" }, "make it 5": { time: "17:00" }, "no": { answer: "no" }, "tablet": { asks_medical: true },
  "Sunday": { date: "2026-12-27" }, "yes but": { answer: "yes", time: "18:00" }, "2 pm": { date: WED, time: "14:00" }, "tomorrow evening": { date: WED, part: "evening" },
};
async function talk(lines: string[], ip = "1.1.1.1", now = NOW) {
  let t: Turn = await startTalk("en", ip, now);
  for (const text of lines) t = await takeTurn({ state: t.state, text, lang: "en" }, ip, now);
  return t;
}
const UP_TO_CONFIRM = ["I am Riya", "nine zero zero zero zero zero one two three four", "my tooth hurts", "tomorrow at 4:30"];
async function calendar(date = WED) {
  const { tenant, logins } = await ensureDemo(NOW);
  const ctx = await withClinic(await cookieFor(logins.reception.id, tenant.id));
  return { ctx, tenant, logins, appts: (await dayView(ctx, date, NOW)).appointments };
}

describe("AI receptionist", () => {
  it("collects the details, repeats them back, and books only after a yes", async () => {
    script(FORM);
    const t = await talk(UP_TO_CONFIRM);
    expect(t.step).toBe("confirm");
    for (const x of ["Riya Sample", "90000 01234", "tooth pain", "Wednesday 23 December", "4:30 pm"]) expect(t.say).toContain(x);
    expect((await calendar()).appts).toHaveLength(0);
    const done = await takeTurn({ state: t.state, text: "Yes please.", lang: "en" }, "1.1.1.1", NOW);
    expect(done.step).toBe("booked");
    expect(done.bookedDate).toBe(WED);
    const [a] = (await calendar()).appts;
    expect(a).toMatchObject({ time: "16:30", source: "ai_call", status: "booked" });
    expect(a.patient!.name).toBe("Riya Sample");
    expect(a.chairId && a.doctorLoginId).toBeTruthy();
    // The same yes again doesn't book twice.
    await expect(takeTurn({ state: t.state, text: "yes", lang: "en" }, "1.1.1.1", NOW)).rejects.toThrow();
    expect((await calendar()).appts).toHaveLength(1);
  });

  it("keeps the full phone number out of the clinic record and away from the AI", async () => {
    script(FORM);
    const t = await talk([...UP_TO_CONFIRM, "yes"]);
    expect(t.step).toBe("booked");
    const { dump } = await inspectStore();
    expect(dump).not.toContain("9000001234");
    expect(dump).toContain("phone ends 1234");
    expect(sent.join()).not.toMatch(/9000001234|90000 01234|nine zero zero/);
  });

  it("does not book on no, a change, or anything unclear", async () => {
    script(FORM);
    const t = await talk(UP_TO_CONFIRM);
    const say = (text: string) => takeTurn({ state: t.state, text, lang: "en" }, "1.1.1.1", NOW);
    expect((await say("no")).step).toBe("collect");
    expect((await say("hmm maybe")).say).toContain("haven't booked");
    const later = await say("yes but at 6");
    expect(later.step).toBe("confirm");
    expect(later.say).toContain("6:00 pm");
    expect((await say("make it 5")).say).toContain("5:00 pm");
    expect((await calendar()).appts).toHaveLength(0);
    for (const y of ["yes", "Yes, please book it.", "OK go ahead", "that's perfect, thank you"]) expect(isClearYes(y), y).toBe(true);
    for (const n of ["no", "yes but at 6", "not ok", "is that right", "yes at 5", "don't book it", "thank you"]) expect(isClearYes(n), n).toBe(false);
  });

  it("offers only free times inside opening hours", async () => {
    script(FORM);
    const { ctx, logins } = await calendar();
    const chairs = await store.clinic.listChairs(ctx.tenant.id);
    for (const [i, doc] of Array.from([logins.doctor.id, logins.owner.id].entries())) await book(ctx, { date: WED, time: "16:30", minutes: 30, chairId: chairs[i].id, doctorLoginId: doc, patient: { name: `X${i}` } });
    const full = await talk(UP_TO_CONFIRM);
    expect(full.step).toBe("collect");
    expect(full.say).toContain("isn't free");
    expect(full.say).toContain("4:00 pm or 5:00 pm");
    const lunch = await talk([...UP_TO_CONFIRM.slice(0, 3), "tomorrow at 2 pm"]);
    expect(lunch.say).toContain("isn't free");
    expect(lunch.say).toContain("1:00 pm");
    const sunday = await talk([...UP_TO_CONFIRM.slice(0, 3), "Sunday"]);
    expect(sunday.say).toContain("closed");
    expect(sunday.say).toContain("Monday 28 December");
    expect((await talk([...UP_TO_CONFIRM.slice(0, 3), "tomorrow evening"])).say).toMatch(/5:00 pm, 6:\d\d pm or 8:00 pm/);
  });

  it("offers another time if the slot goes before the yes, and two callers never share one", async () => {
    script(FORM);
    const { ctx, logins } = await calendar();
    const t = await talk(UP_TO_CONFIRM);
    const chairs = await store.clinic.listChairs(ctx.tenant.id);
    for (const [i, doc] of Array.from([logins.doctor.id, logins.owner.id].entries())) await book(ctx, { date: WED, time: "16:30", minutes: 30, chairId: chairs[i].id, doctorLoginId: doc, patient: { name: `X${i}` } });
    const r = await takeTurn({ state: t.state, text: "yes", lang: "en" }, "1.1.1.1", NOW);
    expect(r.step).toBe("collect");
    expect(r.say).toContain("just took that time");

    const pair = await Promise.all(["2.2.2.2", "3.3.3.3", "4.4.4.4"].map((ip) => talk([...UP_TO_CONFIRM, "make it 5"], ip)));
    await Promise.all(pair.map((p, i) => takeTurn({ state: p.state, text: "yes", lang: "en" }, ["2.2.2.2", "3.3.3.3", "4.4.4.4"][i], NOW)));
    const live = (await calendar()).appts.filter((a) => a.time === "17:00" && a.status === "booked");
    expect(new Set(live.map((a) => a.chairId)).size).toBe(live.length);
    expect(new Set(live.map((a) => a.doctorLoginId)).size).toBe(live.length);
  });

  it("never gives medicine advice, even if the AI writes some", async () => {
    setAgentModel(async () => ({ content: [{ type: "text", text: `Take ibuprofen 400. {"asks_medical":true,"reply":"take ibuprofen"}` }], stop_reason: "end_turn" }));
    const t = await talk(["which tablet should I take?"]);
    expect(t.say).toContain("can't advise");
    expect(t.say).not.toMatch(/ibuprofen/i);
  });

  it("only ever touches the demo clinic, rejects tampered state, and can be switched off", async () => {
    script(FORM);
    const real = await approvedClinic("Real Dental");
    await talk([...UP_TO_CONFIRM, "yes"]);
    expect(await store.clinic.listAppointments(real.tenant.id, "2026-01-01T00:00:00Z", "2027-12-31T00:00:00Z")).toHaveLength(0);
    const t = await talk(["I am Riya"]);
    await expect(takeTurn({ state: `${t.state}x`, text: "yes" }, "1.1.1.1", NOW)).rejects.toThrow();
    await setFeature("dantya_demo", false);
    await expect(startTalk("en", "1.1.1.1", NOW)).rejects.toThrow(/Not found/);
  });

  it("hears phone numbers said in different ways", () => {
    expect(takePhone("it's 98450 12345 thanks")).toMatchObject({ phone: "+919845012345", text: "it's [phone number] thanks" });
    expect(takePhone("nine eight four five zero double one two three four").phone).toBe("+919845011234");
    expect(takePhone("+91 98450-12345").phone).toBe("+919845012345");
    expect(takePhone("98450 123")).toMatchObject({ phone: null, partial: true });
    expect(takePhone("one tooth hurts, tomorrow at 4:30")).toMatchObject({ phone: null, partial: false, text: "one tooth hurts, tomorrow at 4:30" });
  });
});

describe("AI receptionist emergencies", () => {
  it("alerts reception at once, books nothing, and works even when the AI is down", async () => {
    setAgentModel(async () => { throw new Error("AI down"); });
    const t = await talk(["my face is swollen since morning"]);
    expect(t.step).toBe("urgent");
    expect(t.say).toContain("108");
    const { ctx } = await calendar();
    expect(await openUrgent(ctx, NOW)).toMatchObject([{ sign: "Swelling", name: "", phoneEnds: "" }]);
    // Name and number are added to the same alert.
    script(FORM);
    let u = await takeTurn({ state: t.state, text: "90000 05678", lang: "en" }, "1.1.1.1", NOW);
    u = await takeTurn({ state: u.state, text: "Riya", lang: "en" }, "1.1.1.1", NOW);
    expect(u.say).toContain("reception has your details");
    // A yes or a time afterwards still books nothing.
    u = await takeTurn({ state: u.state, text: "yes", lang: "en" }, "1.1.1.1", NOW);
    u = await takeTurn({ state: u.state, text: "tomorrow at 4:30", lang: "en" }, "1.1.1.1", NOW);
    expect(u.step).toBe("urgent");
    expect((await calendar()).appts).toHaveLength(0);
    const list = await openUrgent(ctx, NOW);
    expect(list).toMatchObject([{ name: "Riya Sample", phoneEnds: "5678" }]);
    await closeUrgent(ctx, list[0].id, NOW);
    expect(await openUrgent(ctx, NOW)).toHaveLength(0);
  });

  it("catches an emergency in the middle of confirming, and one only the AI spots", async () => {
    script({ ...FORM, "jaw feels huge": { urgent: true, problem: "jaw looks huge" } });
    const t = await talk(UP_TO_CONFIRM);
    expect((await takeTurn({ state: t.state, text: "yes but it is bleeding a lot", lang: "en" }, "1.1.1.1", NOW)).step).toBe("urgent");
    expect((await talk(["my jaw feels huge"])).step).toBe("urgent");
    expect((await calendar()).appts).toHaveLength(0);
  });

  it("knows the signs, and leaves ordinary problems alone", () => {
    for (const s of ["I can't breathe properly", "it's hard to swallow", "the bleeding won't stop", "there is a lot of blood", "swelling on my cheek", "my son fell down and broke a tooth", "I had an accident", "high fever and tooth pain"]) expect(emergencyIn(s), s).not.toBe("");
    for (const s of ["tooth pain", "gums bleed when I brush", "there is no swelling", "I want a cleaning", "I don't have any swelling", "a cap fell"]) expect(emergencyIn(s), s).toBe("");
  });
});

describe("AI receptionist in Hindi", () => {
  it("books a visit in Hindi, with the reason in English for reception", async () => {
    script({ "रिया": { name: "Riya Sample" }, "दर्द": { problem: "tooth pain", problem_said: "दाँत में दर्द" }, "कल": { date: WED, time: "16:30" } });
    let t = await startTalk("hi", "1.1.1.1", NOW);
    expect(t.say).toContain("एआई");
    for (const text of ["मेरा नाम रिया है", "नौ शून्य शून्य शून्य शून्य शून्य एक दो तीन चार", "दाँत में दर्द है", "कल साढ़े चार बजे"]) t = await takeTurn({ state: t.state, text, lang: "hi" }, "1.1.1.1", NOW);
    for (const x of ["Riya Sample", "90000 01234", "दाँत में दर्द", "कल, बुधवार, 23 दिसंबर", "शाम 4:30 बजे"]) expect(t.say).toContain(x);
    t = await takeTurn({ state: t.state, text: "हाँ, बुक कर दीजिए", lang: "hi" }, "1.1.1.1", NOW);
    expect(t.step).toBe("booked");
    expect((await calendar()).appts).toMatchObject([{ time: "16:30", reason: "tooth pain · phone ends 1234", source: "ai_call" }]);
  });
  it("knows a Hindi yes, a Hindi number and a Hindi emergency", () => {
    for (const y of ["हाँ", "जी हां", "ठीक है", "हाँ जी, कर दीजिए", "haan kar do"]) expect(isClearYes(y), y).toBe(true);
    for (const n of ["नहीं", "हाँ लेकिन पाँच बजे", "ठीक नहीं है", "मत करो", "जी"]) expect(isClearYes(n), n).toBe(false);
    expect(takePhone("मेरा नंबर ९८४५० १२३४५ है").phone).toBe("+919845012345");
    expect(takePhone("nau aath char paanch shunya ek do teen char paanch").phone).toBe("+919845012345");
    for (const s of ["चेहरे पर सूजन है", "खून बंद नहीं हो रहा", "साँस लेने में दिक्कत है", "मुँह पर चोट लगी है", "सूजन नहीं जा रही", "chehre par soojan hai", "तेज़ बुखार है"]) expect(emergencyIn(s), s).not.toBe("");
    for (const s of ["दाँत में दर्द है", "सूजन नहीं है", "सफ़ाई करवानी है", "ब्रश करने पर थोड़ा खून आता है"]) expect(emergencyIn(s), s).toBe("");
  });
});

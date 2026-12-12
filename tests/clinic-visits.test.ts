// Radana Clinic v1, part B: doctor visits, AI notes, handoff to reception.
import { describe, it, expect, afterEach } from "vitest";
import { freshStore, approvedClinic, cookieFor } from "./helpers";
import { store } from "@/lib/store";
import * as admin from "@/lib/admin";
import { withClinic } from "@/lib/auth/clinic-scope";
import { setPasswordWithLink } from "@/lib/auth/studio";
import * as staff from "@/lib/clinic/staff";
import * as settings from "@/lib/clinic/settings";
import * as desk from "@/lib/clinic/desk";
import * as visits from "@/lib/clinic/visits";
import { setAiNotesClients, matchTreatments } from "@/lib/clinic/ai-notes";

freshStore();
afterEach(() => { setAiNotesClients(null, null); delete process.env.SARVAM_API_KEY; delete process.env.ANTHROPIC_API_KEY; });

async function clinic(name: string) {
  const c = await approvedClinic(name);
  await admin.savePlan(c.tenant.id, "core", "none", { website: true, tool: true, voice: false });
  const owner = await withClinic(await cookieFor(c.login.id, c.tenant.id));
  const add = async (email: string, role: "doctor" | "reception", n: string) => {
    const r = await staff.inviteStaff(owner, { email, name: n, role });
    await setPasswordWithLink(r.link!.split("#")[1], "correct horse battery");
    return withClinic(await cookieFor(r.loginId, owner.tenant.id));
  };
  const slug = name.split(" ")[0].toLowerCase();
  const doc = await add(`dr@${slug}.in`, "doctor", "Dr. Rao");
  const doc2 = await add(`dr2@${slug}.in`, "doctor", "Dr. Iyer");
  const rec = await add(`desk@${slug}.in`, "reception", "Kavya");
  const chair = await settings.addChair(owner, "Chair 1");
  const rct = await settings.addPrice(owner, { name: "RCT · molar", category: "Endodontics", price: "4500" });
  const xray = await settings.addPrice(owner, { name: "IOPA X-ray", category: "Investigation", price: "300" });
  const appt = await desk.book(rec, { patient: { name: "Asha", phone: "9845012345", medicalAlerts: "Penicillin allergy" }, date: "2026-12-14", time: "10:00", chairId: chair.id, doctorLoginId: doc.login.id, reason: "Tooth pain" });
  return { owner, doc, doc2, rec, chair, rct, xray, appt };
}

describe("doctor visits", () => {
  it("opens the visit, puts the patient in the chair, signs and hands over to reception without clinical notes", async () => {
    const { doc, rec, rct, xray, appt } = await clinic("Visit Dental");
    const { visit } = await visits.openVisit(doc, appt.id);
    expect((await store.clinic.getAppointment(appt.id))!.status).toBe("in_chair");
    await visits.saveVisit(doc, visit.id, { notes: { complaint: "Pain lower left, 2 days", diagnosis: "Irreversible pulpitis 36" }, teeth: [{ tooth: "36", note: "deep caries" }] });
    await expect(visits.saveVisit(doc, visit.id, { teeth: [{ tooth: "99" }] })).rejects.toThrow(/isn't a tooth number/);
    await expect(visits.saveVisit(doc, visit.id, { items: [{ priceItemId: "nope" }] })).rejects.toThrow(/price list/);
    const signed = await visits.signAndSend(doc, visit.id, {
      items: [{ priceItemId: xray.id, tooth: "36" }, { priceItemId: rct.id, tooth: "36" }],
      plan: "RCT sessions 2 and 3, then crown", nextVisit: { inDays: 7, minutes: 45, reason: "RCT session 2" }, deskNote: "Give after-care sheet",
    });
    expect([signed.status, signed.transcript]).toEqual(["signed", ""]);
    expect((await store.clinic.getAppointment(appt.id))!.status).toBe("done");
    await expect(visits.saveVisit(doc, visit.id, { plan: "changed" })).rejects.toThrow(/signed/);

    const [h] = await visits.handoffs(rec, new Date());
    expect(h.patient?.name).toBe("Asha");
    expect(h.totalPaise).toBe(480000);
    expect(h.nextVisit).toEqual({ inDays: 7, minutes: 45, withSameDoctor: true, reason: "RCT session 2" });
    expect(JSON.stringify(h)).not.toMatch(/pulpitis|caries|Pain lower/); // no clinical notes at the desk
    const forDesk = await visits.patientVisits(rec, h.patient!.id);
    expect(JSON.stringify(forDesk)).not.toMatch(/pulpitis/);
    const forDoc = await visits.patientVisits(doc, h.patient!.id);
    expect(JSON.stringify(forDoc)).toMatch(/pulpitis/);
    await visits.markDeskDone(rec, visit.id);
    expect(await visits.handoffs(rec, new Date())).toEqual([]);
  });

  it("only the visit's doctor or the owner writes; reception can't open notes", async () => {
    const { doc, doc2, rec, owner, appt } = await clinic("Wall Dental");
    await expect(visits.openVisit(rec, appt.id)).rejects.toThrow(/doesn't have access/);
    await expect(visits.openVisit(doc2, appt.id)).rejects.toThrow(/another doctor/);
    const { visit } = await visits.openVisit(doc, appt.id);
    await expect(visits.saveVisit(doc2, visit.id, { plan: "x" })).rejects.toThrow(/another doctor's visit/);
    expect((await visits.saveVisit(owner, visit.id, { plan: "owner adds" })).plan).toBe("owner adds");
    await expect(visits.signAndSend(doc, visit.id, {})).rejects.toThrow(/at least one line/);
  });

  it("another clinic can't reach the visit", async () => {
    const one = await clinic("Alpha Dental");
    const two = await clinic("Beta Dental");
    const { visit } = await visits.openVisit(one.doc, one.appt.id);
    await expect(visits.saveVisit(two.owner, visit.id, { plan: "x" })).rejects.toThrow(/Not found/);
    await expect(visits.openVisit(two.owner, one.appt.id)).rejects.toThrow(/Not found/);
  });
});

describe("AI notes", () => {
  it("needs the patient's agreement and both keys", async () => {
    const { doc, appt } = await clinic("Consent Dental");
    const { visit } = await visits.openVisit(doc, appt.id);
    await expect(visits.addAudioPiece(doc, visit.id, new Blob(["x"]), false)).rejects.toThrow(/patient first/);
    await expect(visits.addAudioPiece(doc, visit.id, new Blob(["x"]), true)).rejects.toThrow(/aren't switched on/);
  });

  it("transcribes pieces, drafts notes into empty fields only, suggests price-list items, counts one use per visit", async () => {
    process.env.SARVAM_API_KEY = "test"; process.env.ANTHROPIC_API_KEY = "test";
    const pieces = ["Patient says pain in lower left tooth for two days.", "Deep caries on 36, tender. Started root canal, access opening done. IOPA taken."];
    let sentPrompt = "";
    setAiNotesClients(async () => pieces.shift() ?? "", async (_s, prompt) => {
      sentPrompt = prompt;
      return 'Here: {"complaint":"Pain lower left, 2 days","findings":"Deep caries 36, TTP","xray":"IOPA 36","diagnosis":"","doneToday":"Access opening 36","medicines":"","advice":"","teeth":[{"tooth":"36","note":"deep caries"},{"tooth":"99","note":"bad"}],"treatments":["root canal molar","IOPA X-ray"]}';
    });
    const { doc, appt, rct, xray } = await clinic("Ai Dental");
    const { visit } = await visits.openVisit(doc, appt.id);
    await visits.saveVisit(doc, visit.id, { notes: { complaint: "Typed by doctor" } });
    await visits.addAudioPiece(doc, visit.id, new Blob(["a"], { type: "audio/webm" }), true);
    await visits.addAudioPiece(doc, visit.id, new Blob(["b"], { type: "audio/webm" }), true);
    const r = await visits.draftFromTranscript(doc, visit.id);
    expect(sentPrompt).toMatch(/Deep caries on 36/);
    expect(sentPrompt).toMatch(/Penicillin allergy/);
    expect(sentPrompt).not.toMatch(/Asha|98450/); // no name or phone sent
    expect(r.visit.notes.complaint).toBe("Typed by doctor"); // the doctor's typing wins
    expect(r.visit.notes.findings).toBe("Deep caries 36, TTP");
    expect(r.visit.teeth).toEqual([{ tooth: "36", note: "deep caries" }]);
    expect(r.suggested.map((s) => s.priceItemId).sort()).toEqual([rct.id, xray.id].sort());
    await visits.draftFromTranscript(doc, visit.id); // again for the same visit: still one use
    expect((await visits.aiNotesStatus(doc)).used).toBe(1);
    const signed = await visits.signAndSend(doc, visit.id, {});
    expect(signed.transcript).toBe("");
  });

  it("matches heard treatments to the price list by words", () => {
    const list = [{ id: "a", name: "RCT · molar", active: true }, { id: "b", name: "Scaling and polishing", active: true }, { id: "c", name: "Zirconia crown", active: false }];
    expect(matchTreatments(["rct on the molar", "scaling", "zirconia crown"], list).map((x) => x.id)).toEqual(["a", "b"]);
  });
});

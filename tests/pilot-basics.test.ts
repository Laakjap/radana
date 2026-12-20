// Pilot basics: feature switches, prescriptions, patient import, printable bill switch,
// error alerts and the enquiry funnel.
import { describe, it, expect } from "vitest";
import { freshStore, cookieFor } from "./helpers";
import { store } from "@/lib/store";
import { withClinic } from "@/lib/auth/clinic-scope";
import { ensureDemo } from "@/lib/demo-mode";
import { featureOn, setFeature, getFeatures } from "@/lib/features";
import { openVisit, saveVisit, signAndSend } from "@/lib/clinic/visits";
import { allergyWarnings, saveTemplate, listTemplates, deleteTemplate, medicineNames, rxText, saveDoctorDetails, getDoctorDetails } from "@/lib/clinic/rx";
import { importPatients, parseGender, parseBirthYear } from "@/lib/clinic/import";
import { parseCsv } from "@/components/clinic/ImportClient";
import { reportError, recentErrors, safeMessage } from "@/lib/alerts";
import { funnel } from "@/lib/clinic/funnel";

freshStore();
const NOW = new Date("2026-12-21T05:00:00Z"); // 10:30 am India

async function demo() {
  const { tenant, logins } = await ensureDemo(NOW);
  const ctx = async (id: string) => withClinic(await cookieFor(id, tenant.id));
  return { tenant, owner: await ctx(logins.owner.id), desk: await ctx(logins.reception.id), doctor: await ctx(logins.doctor.id) };
}

describe("feature switches", () => {
  it("are on by default, turn off at once, and are logged", async () => {
    expect(await getFeatures()).toMatchObject({ home_v5: true, prescriptions: true, patient_import: true, print_bill: true, funnel: true });
    await setFeature("prescriptions", false);
    expect(await featureOn("prescriptions")).toBe(false);
    expect((await store.listAudit()).some((a) => /Prescriptions for doctors turned off/.test(a.action))).toBe(true);
    await setFeature("prescriptions", true);
    expect(await featureOn("prescriptions")).toBe(true);
    await expect(setFeature("nope", true)).rejects.toThrow();
  });
});

describe("prescriptions", () => {
  it("saves lines with the visit, keeps them through note edits, locks them on signing, and remembers medicine names", async () => {
    const { tenant, doctor } = await demo();
    const appt = (await store.clinic.listAppointments(tenant.id, "2026-12-20T00:00:00Z", "2026-12-22T00:00:00Z")).find((a) => a.doctorLoginId === doctor.login.id || !a.doctorLoginId)!;
    const { visit } = await openVisit(doctor, appt.id);
    await saveVisit(doctor, visit.id, { rx: [{ medicine: "Paracetamol", dose: "650 mg", when: "SOS", days: "3", note: "" }, { medicine: "", dose: "", when: "", days: "", note: "" }] });
    // Editing notes without sending rx keeps the lines.
    const v2 = await saveVisit(doctor, visit.id, { notes: { diagnosis: "Pulpitis 36" } });
    expect(v2.notes.rx).toEqual([{ medicine: "Paracetamol", dose: "650 mg", when: "SOS", days: "3", note: "" }]);
    const signed = await signAndSend(doctor, visit.id, {});
    expect(signed.status).toBe("signed");
    await expect(saveVisit(doctor, visit.id, { rx: [] })).rejects.toThrow(/signed/);
    expect(await medicineNames(doctor)).toContain("Paracetamol");
    await saveDoctorDetails(doctor, { name: "Dr. Meera Rao", qualifications: "BDS, MDS", regNo: "KA-12345" });
    const p = (await store.clinic.getPatient(visit.patientId))!;
    const text = rxText("Smile Care", signed, p, await getDoctorDetails(tenant.id, doctor.login.id));
    expect(text).toContain("1. Paracetamol 650 mg · SOS · 3 days");
    expect(text).toContain("Reg. KA-12345");
  });

  it("warns on a recorded allergy, and keeps templates per clinic for doctors only", async () => {
    expect(allergyWarnings("Allergic to penicillin", [{ medicine: "Amoxicillin", dose: "500 mg", when: "1-0-1", days: "5", note: "" }])).toHaveLength(1);
    expect(allergyWarnings("Diabetic", [{ medicine: "Paracetamol", dose: "", when: "", days: "", note: "" }])).toHaveLength(0);
    expect(allergyWarnings("", [{ medicine: "Amoxicillin", dose: "", when: "", days: "", note: "" }])).toHaveLength(0);
    const { doctor, desk } = await demo();
    const list = await saveTemplate(doctor, { name: "After extraction", lines: [{ medicine: "Paracetamol", dose: "650 mg", when: "SOS", days: "3" }], advice: "Cold food today." });
    expect(list[0].name).toBe("After extraction");
    await expect(saveTemplate(doctor, { name: "Empty", lines: [] })).rejects.toThrow(/at least one/);
    await expect(listTemplates(desk)).rejects.toThrow(/access/);
    expect(await deleteTemplate(doctor, list[0].id)).toHaveLength(0);
  });
});

describe("patient import", () => {
  it("reads CSV, checks without saving, skips repeats and existing patients, and points at bad rows", async () => {
    const rows = parseCsv('Name,Mobile,Sex,DOB,Allergies\n"Rao, Kiran",98450 22222,M,12/05/1990,Penicillin\nSita K,9845033333,F,,\nBad Phone,123,F,,\n\nAsha Rao,9845011001,F,,');
    expect(rows[1][0]).toBe("Rao, Kiran");
    expect(parseGender("M")).toBe("male");
    expect(parseBirthYear("12/05/1990")).toBe(1990);
    const { tenant, owner, desk } = await demo();
    const data = rows.slice(1).map((r) => ({ name: r[0], phone: r[1], gender: r[2], dob: r[3], alerts: r[4] }));
    const before = (await store.clinic.searchPatients(tenant.id, "Kiran")).length;
    const dry = await importPatients(owner, data, { dryRun: true, firstRow: 2 }, NOW);
    expect(dry.added).toBe(2); // Kiran and Sita; Asha Rao is already a demo patient
    expect(dry.errors).toEqual([{ row: 4, message: expect.stringMatching(/mobile/) }]);
    expect((await store.clinic.searchPatients(tenant.id, "Kiran")).length).toBe(before); // nothing saved
    const real = await importPatients(owner, data, { dryRun: false, firstRow: 2 }, NOW);
    expect(real.added).toBe(2);
    const again = await importPatients(owner, data, { dryRun: false, firstRow: 2 }, NOW);
    expect(again.added).toBe(0);
    await expect(importPatients(desk, data, { dryRun: true }, NOW)).rejects.toThrow(/access/);
    expect((await store.listAudit({ tenantId: tenant.id })).some((a) => a.action === "Imported 2 patients from a file")).toBe(true);
  });
});

describe("error alerts", () => {
  it("keeps the error without personal details", async () => {
    expect(safeMessage(new Error("failed for asha@x.in on +91 98450 11001 token abcdefghijklmnopqrstuvwxyz0123456789"))).toBe("Error: failed for [email] on [number] token [token]");
    await reportError("/api/studio/clinic/bills/:id", new Error("boom"), NOW);
    expect((await recentErrors())[0]).toMatchObject({ where: "/api/studio/clinic/bills/:id", message: "Error: boom" });
  });
});

describe("enquiry funnel", () => {
  it("counts requests and appointments for the owner and lists who to follow up", async () => {
    const { owner, desk } = await demo();
    const f = await funnel(owner, "week", NOW);
    expect(f.stages[0]).toMatchObject({ label: "Website requests", value: 1 });
    expect(f.follow.some((x) => x.kind === "request" && x.patientName === "Deepa Iyer")).toBe(true);
    await expect(funnel(desk, "week", NOW)).rejects.toThrow(/access/);
  });
});

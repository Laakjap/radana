// Test-run polish (14 Dec): setup checklist, one-off bill items, renaming the team.
import { describe, it, expect } from "vitest";
import { freshStore, approvedClinic, cookieFor } from "./helpers";
import * as admin from "@/lib/admin";
import { withClinic } from "@/lib/auth/clinic-scope";
import * as staff from "@/lib/clinic/staff";
import * as settings from "@/lib/clinic/settings";
import * as desk from "@/lib/clinic/desk";
import * as billing from "@/lib/clinic/billing";
import { setupChecklist } from "@/lib/clinic/owner";
import { store } from "@/lib/store";

freshStore();

async function clinic(name: string) {
  const c = await approvedClinic(name);
  await admin.savePlan(c.tenant.id, "clinic", "none", { website: true, tool: true, voice: false });
  return withClinic(await cookieFor(c.login.id, c.tenant.id));
}

describe("test-run polish", () => {
  it("lists what the owner still has to set up, and clears as it gets done", async () => {
    const owner = await clinic("Checklist Dental");
    await store.updateLogin(owner.login.id, { name: "" });
    let todo = (await setupChecklist(owner)).map((t) => t.key);
    expect(todo).toEqual(expect.arrayContaining(["chairs", "prices", "team", "names"]));
    await settings.addChair(owner, { name: "Chair 1" });
    await settings.addStarterList(owner);
    todo = (await setupChecklist(owner)).map((t) => t.key);
    expect(todo).not.toContain("chairs");
    expect(todo).toContain("prices"); // the starter list is at ₹0
    await settings.addPrice(owner, { name: "Consultation", price: "500" });
    await staff.renameStaff(owner, owner.login.id, "Dr. Patil");
    await staff.inviteStaff(owner, { email: "desk@cl.in", name: "Asha", role: "reception" });
    todo = (await setupChecklist(owner)).map((t) => t.key);
    expect(todo.filter((k) => k !== "site")).toEqual([]);
  });

  it("bills a one-off item that isn't on the price list, with a name and a price", async () => {
    const owner = await clinic("One Off Dental");
    const a = await desk.walkIn(owner, { patient: { name: "Ravi" } });
    const { invoice } = await billing.createBill(owner, { patientId: a.patientId, lines: [{ name: "Night guard", price: "2500", qty: 1 }] });
    expect(invoice.lines[0]).toMatchObject({ priceItemId: "", name: "Night guard", pricePaise: 250000, taxPct: 0 });
    expect(invoice.totalPaise).toBe(250000);
    await expect(billing.createBill(owner, { patientId: a.patientId, lines: [{ name: "", price: "100" }] })).rejects.toThrow(/name/);
    await expect(billing.createBill(owner, { patientId: a.patientId, lines: [{ name: "X", price: "" }] })).rejects.toThrow(/price/);
    await expect(billing.createBill(owner, { patientId: a.patientId, lines: [{ priceItemId: "nope" }] })).rejects.toThrow(/price list/);
  });

  it("lets only the owner rename someone in this clinic", async () => {
    const owner = await clinic("Rename Dental");
    const inv = await staff.inviteStaff(owner, { email: "dr@rn.in", name: "Dr R", role: "doctor" });
    await staff.renameStaff(owner, inv.loginId, "Dr. Rao");
    expect((await store.getLogin(inv.loginId))?.name).toBe("Dr. Rao");
    const other = await clinic("Elsewhere Dental");
    await expect(staff.renameStaff(other, inv.loginId, "Hijack")).rejects.toThrow(/Not found/);
    await expect(staff.renameStaff(owner, inv.loginId, "  ")).rejects.toThrow(/name/);
  });
});

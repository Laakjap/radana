// Ops rules: BR-5, BR-8 to BR-13, BR-16 to BR-28, BR-48, BR-57, BR-58, BR-63, BR-66, BR-67.
import { describe, it, expect } from "vitest";
import { freshStore, approvedClinic, publishable, cookieFor } from "./helpers";
import { store } from "@/lib/store";
import * as admin from "@/lib/admin";
import * as studio from "@/lib/studio";
import { withClinic } from "@/lib/auth/clinic-scope";
import { subdomainProblem, freeSubdomain } from "@/lib/subdomains";
import { onboardingChecks, siteChecks, blocking, findAdRisk } from "@/lib/checks";
import { isLive } from "@/lib/resolve";
import { newTenant } from "@/lib/tenants";

freshStore();

const base = { registeredName: "R", contactNumber: "9845033333", email: "x@y.in", location: "HSR Layout, Bengaluru", mapsLink: "https://maps.app.goo.gl/x" };

describe("clinic status (BR-12, BR-13)", () => {
  it("allows only the agreed moves", async () => {
    const t = await admin.createClinic({ ...base, brandName: "Move Dental" });
    await expect(admin.setSuspended(t.id, true)).rejects.toThrow(/can't go/); // in review → suspended
    await expect(admin.requestChanges(t.id, "")).rejects.toThrow(/Write what/); // BR-12 note required
    await admin.requestChanges(t.id, "Add your maps link");
    await expect(admin.approveClinic(t.id, "")).rejects.toThrow(/can't go/); // changes requested → approved
    const r = await store.getTenant(t.id);
    r!.status = "pending_review";
    await store.saveTenant(r!);
    await admin.rejectClinic(t.id, "Not a dental clinic");
    await expect(admin.setSuspended(t.id, false)).rejects.toThrow(/can't go/);
  });

  it("BR-8: onboarding checks need all six fields with valid phone, email and maps link", () => {
    const { tenant } = newTenant({ ...base, brandName: "Ok", contactNumber: "12345", email: "bad", mapsLink: "https://example.com" });
    expect(blocking(onboardingChecks(tenant)).map((c) => c.label).sort()).toEqual(["Email", "Google Maps link", "Phone number"]);
  });
});

describe("approval and logins (BR-14, BR-63, BR-66)", () => {
  it("a new email gets a login and a setup link; an existing login just gains the clinic", async () => {
    const one = await approvedClinic("Owner One", { email: "dr@shared.in" });
    expect(one.setupToken).toBeTruthy();
    const t2 = await admin.createClinic({ ...base, brandName: "Owner Two", email: "DR@shared.in" });
    const r = await admin.approveClinic(t2.id, "");
    expect(r.created).toBe(false);
    expect(r.token).toBeNull();
    expect(r.login.id).toBe(one.login.id);
    expect((await studio.myClinics(one.login.id)).length).toBe(2);
  });

  it("every log entry says who did it", async () => {
    const { tenant, login } = await approvedClinic("Who Dental");
    const ctx = await withClinic(await cookieFor(login.id, tenant.id));
    await studio.saveDraft(ctx, { ...ctx.tenant.site.draft, tagline: "x" });
    const log = await store.listAudit({ tenantId: tenant.id });
    expect(log.every((e) => ["ops", "login", "system", "public"].includes(e.actorType) && e.actorLabel)).toBe(true);
    expect(log.some((e) => e.actorType === "ops")).toBe(true);
    expect(log.some((e) => e.actorType === "login" && e.actorLoginId === login.id)).toBe(true);
  });
});

describe("subdomains (BR-9, BR-10, BR-57, BR-58, BR-18)", () => {
  it("format: lowercase, digits, single inner hyphens, 3–40 characters", async () => {
    for (const ok of ["smile", "smile-care", "a1b2", "abc"]) expect(await subdomainProblem(ok)).toBeNull();
    for (const bad of ["-smile", "smile-", "smile--care", "Smile", "ab", "x".repeat(41), "smile_care", "smile.care"]) expect(await subdomainProblem(bad)).not.toBeNull();
  });

  it("reserved words are never given out, and Ops can edit the list", async () => {
    for (const w of ["www", "app", "ops", "admin", "api", "mail", "studio", "demo", "help", "blog"]) expect(await subdomainProblem(w)).toMatch(/reserved/);
    await admin.addReserved("smile");
    expect(await subdomainProblem("smile")).toMatch(/reserved/);
    await admin.removeReserved("smile");
    expect(await subdomainProblem("smile")).toBeNull();
    expect(await freeSubdomain("Studio", "HSR")).not.toBe("studio");
  });

  it("unique across clinics, and a released name is held for 6 months", async () => {
    const a = await approvedClinic("Hold Dental");
    const b = await approvedClinic("Other Dental");
    const old = a.tenant.domain.subdomain;
    expect(await subdomainProblem(old, b.tenant.id)).toMatch(/used by another/);
    const now = new Date("2027-01-01T00:00:00Z");
    await admin.saveDomain(a.tenant.id, { subdomain: "hold-new", customDomain: "", customVerified: false }, now);
    expect(await store.getTenantBySlug(old)).toBeNull(); // BR-18 old address stops working
    expect(await subdomainProblem(old, b.tenant.id, new Date("2027-06-30T00:00:00Z"))).toMatch(/released recently/);
    expect(await subdomainProblem(old, b.tenant.id, new Date("2027-07-02T00:00:00Z"))).toBeNull();
  });

  it("BR-16/BR-17: a custom domain belongs to one clinic and serves only once verified", async () => {
    const a = await approvedClinic("Dom A");
    const b = await approvedClinic("Dom B");
    await admin.saveDomain(a.tenant.id, { subdomain: a.tenant.domain.subdomain, customDomain: "www.doma.in", customVerified: false });
    await expect(admin.saveDomain(b.tenant.id, { subdomain: b.tenant.domain.subdomain, customDomain: "https://WWW.doma.in/", customVerified: false })).rejects.toThrow(/another clinic/);
    const { findTenantByKey } = await import("@/lib/resolve");
    expect(await findTenantByKey("d~www.doma.in")).toBeNull();
    await admin.saveDomain(a.tenant.id, { subdomain: a.tenant.domain.subdomain, customDomain: "www.doma.in", customVerified: true });
    expect((await findTenantByKey("d~www.doma.in"))?.id).toBe(a.tenant.id);
  });

  it("BR-5: Studio has no way to change status, plan, care plan, modules or address", async () => {
    const { tenant, login } = await approvedClinic("Five Dental");
    const ctx = await withClinic(await cookieFor(login.id, tenant.id));
    await studio.saveDraft(ctx, { ...ctx.tenant.site.draft, status: "approved", plan: "ai", carePlan: "growth", modules: { voice: true }, domain: { subdomain: "stolen" } });
    const after = (await store.getTenant(tenant.id))!;
    expect([after.plan, after.carePlan, after.modules.voice, after.domain.subdomain]).toEqual([tenant.plan, tenant.carePlan, tenant.modules.voice, tenant.domain.subdomain]);
  });
});

describe("publishing (BR-19 to BR-28)", () => {
  it("nothing is public until approved and published", async () => {
    const t = await admin.createClinic({ ...base, brandName: "Pub Dental" });
    expect(isLive(t)).toBe(false);
    await expect(admin.publish(t.id)).rejects.toThrow(/Approve/);
  });

  it("blocked by missing phone, address, doctor, story consent or ad wording", async () => {
    const { tenant } = await approvedClinic("Block Dental");
    const live = await publishable(tenant);
    const d = structuredClone(live.site.draft);
    const cases: [string, (s: typeof d) => void][] = [
      ["Phone number", (s) => (s.phone = "")],
      ["Address and area", (s) => (s.address = "")],
      ["At least one doctor", (s) => (s.doctors = [])],
      ["Patient stories have consent", (s) => (s.stories = [{ id: "s", name: "A", text: "Great", consent: false } as never])],
      ["Advertising wording", (s) => (s.tagline = "The BEST painless dentist")],
    ];
    for (const [label, mutate] of cases) {
      const s = structuredClone(d);
      mutate(s);
      expect(blocking(siteChecks(s)).map((c) => c.label)).toContain(label);
    }
    expect(findAdRisk("No.1 clinic, 100% guaranteed, world-class, cheapest")).toEqual(expect.arrayContaining(["guaranteed", "100%", "cheapest"]));
  });

  it("warnings never block", async () => {
    const { tenant } = await approvedClinic("Warn Dental");
    const live = await publishable(tenant);
    const s = structuredClone(live.site.draft);
    s.doctors[0].regNo = "";
    s.services = [];
    s.seo.title = "short";
    expect(blocking(siteChecks(s))).toHaveLength(0);
  });

  it("BR-26: editing after submit clears the submission", async () => {
    const { tenant, login } = await approvedClinic("Submit Dental");
    await publishable(tenant);
    const ctx = await withClinic(await cookieFor(login.id, tenant.id));
    await studio.submitSite(ctx);
    expect((await store.getTenant(tenant.id))!.site.pendingReview).toBe(true);
    const ctx2 = await withClinic(await cookieFor(login.id, tenant.id));
    await studio.saveDraft(ctx2, { ...ctx2.tenant.site.draft, tagline: "changed" });
    expect((await store.getTenant(tenant.id))!.site.pendingReview).toBe(false);
  });

  it("BR-27: keeps the latest 20 versions; copy into draft never changes the live site", async () => {
    const { tenant } = await approvedClinic("Ver Dental");
    await publishable(tenant);
    for (let i = 0; i < 22; i++) await admin.publish(tenant.id);
    const versions = await store.listVersions(tenant.id);
    expect(versions).toHaveLength(20);
    const t = (await store.getTenant(tenant.id))!;
    const liveBefore = JSON.stringify(t.site.published);
    const old = versions[versions.length - 1];
    old.content.tagline = "old tagline";
    await admin.restore(tenant.id, old.id);
    expect(JSON.stringify((await store.getTenant(tenant.id))!.site.published)).toBe(liveBefore);
  });

  it("BR-28: take offline and suspend hide the site but keep all data", async () => {
    const { tenant } = await approvedClinic("Hide Dental");
    await publishable(tenant);
    await admin.takeOffline(tenant.id);
    let t = (await store.getTenant(tenant.id))!;
    expect(isLive(t)).toBe(false);
    expect(t.site.published).not.toBeNull();
    await admin.publish(tenant.id);
    await admin.setSuspended(tenant.id, true);
    t = (await store.getTenant(tenant.id))!;
    expect(isLive(t)).toBe(false);
    await admin.setSuspended(tenant.id, false);
    expect(isLive((await store.getTenant(tenant.id))!)).toBe(true);
  });
});

describe("care checklists (BR-48, BR-67)", () => {
  it("only Growth clinics, one per month, overdue when open after its month", async () => {
    const { tenant } = await approvedClinic("Care Dental");
    await expect(admin.startCareCheck(tenant.id)).rejects.toThrow(/Growth/);
    await admin.savePlan(tenant.id, "core", "growth", tenant.modules);
    const jan = new Date("2027-01-15T00:00:00Z");
    const c1 = await admin.startCareCheck(tenant.id, jan);
    const c2 = await admin.startCareCheck(tenant.id, jan);
    expect(c2.id).toBe(c1.id);
    expect(c1.month).toBe("2027-01-01");
    expect(await admin.overdueCareChecks(new Date("2027-01-31T00:00:00Z"))).toHaveLength(0);
    expect((await admin.overdueCareChecks(new Date("2027-02-01T00:00:00Z"))).map((c) => c.id)).toEqual([c1.id]);
    expect((await admin.growthWithoutCheck(new Date("2027-02-03T00:00:00Z"))).map((t) => t.id)).toEqual([tenant.id]);
    await admin.saveCareCheck(tenant.id, c1.id, { seo: true, report: true }, "All good", true);
    expect(await admin.overdueCareChecks(new Date("2027-02-01T00:00:00Z"))).toHaveLength(0);
  });
});

describe("test-run fixes", () => {
  it("doesn't repeat the city when the area is just Bangalore", async () => {
    const { splitLocation, defaultSite } = await import("@/lib/site-defaults");
    expect(splitLocation("Bangalore")).toEqual({ area: "", city: "Bengaluru" });
    expect(splitLocation("HSR Layout, Bangalore")).toEqual({ area: "HSR Layout", city: "Bengaluru" });
    expect(defaultSite({ displayName: "Smile", area: "Bangalore" }).seo.title).toBe("Smile | Dental clinic in Bengaluru");
  });
});

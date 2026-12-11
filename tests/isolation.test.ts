// Clinic isolation (BR-1 to BR-4, BR-53, BR-54, BR-61).
// The rule lives in src/lib/auth/clinic-scope.ts (withClinic + ownRecord); these
// tests attack it the way a curious clinic login would.
import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { freshStore, approvedClinic, publishable, cookieFor, bookingBody } from "./helpers";
import { store } from "@/lib/store";
import { withClinic, ownRecord } from "@/lib/auth/clinic-scope";
import { HttpError } from "@/lib/auth/errors";
import * as studio from "@/lib/studio";
import * as admin from "@/lib/admin";
import { takeBooking } from "@/lib/booking";

freshStore();

async function status(p: Promise<unknown>) {
  try {
    await p;
    return 200;
  } catch (e) {
    if (e instanceof HttpError) return e.status;
    throw e;
  }
}

async function setup() {
  const a = await approvedClinic("Alpha Dental");
  const b = await approvedClinic("Bravo Dental");
  const c = await approvedClinic("Charlie Dental");
  const pa = await publishable(a.tenant);
  const pb = await publishable(b.tenant);
  await takeBooking(pa, bookingBody({ name: "Patient of A", phone: "9000000001" }), "1.1.1.1");
  await takeBooking(pb, bookingBody({ name: "Patient of B", phone: "9000000002" }), "2.2.2.2");
  return { a, b, c };
}

describe("clinic isolation", () => {
  it("BR-1: a login reads only its own clinic's draft and booking requests", async () => {
    const { a } = await setup();
    const ctx = await withClinic(await cookieFor(a.login.id, a.tenant.id));
    expect(ctx.tenant.id).toBe(a.tenant.id);
    const list = await studio.myBookings(ctx);
    expect(list.map((x) => x.name)).toEqual(["Patient of A"]);
  });

  it("BR-3/BR-53: putting clinic B's id in the session gives 'not found', same as an id that doesn't exist", async () => {
    const { a, b } = await setup();
    expect(await status(withClinic(await cookieFor(a.login.id, b.tenant.id)))).toBe(404);
    expect(await status(withClinic(await cookieFor(a.login.id, "CLN999")))).toBe(404);
  });

  it("BR-2/BR-3: A can't read, change or move B's booking request by swapping its id", async () => {
    const { a, b } = await setup();
    const ctx = await withClinic(await cookieFor(a.login.id, a.tenant.id));
    const bBooking = (await store.listBookings({ tenantId: b.tenant.id }))[0];
    expect(await status(ownRecord(ctx, () => store.getBooking(bBooking.id)))).toBe(404);
    expect(await status(studio.setMyBookingStatus(ctx, bBooking.id, "contacted"))).toBe(404);
    expect(await status(studio.setMyBookingStatus(ctx, "BKR999", "contacted"))).toBe(404);
    expect((await store.getBooking(bBooking.id))!.status).toBe("new");
  });

  it("BR-2: saving and submitting only ever touch the session's own clinic", async () => {
    const { a, b } = await setup();
    const before = JSON.stringify((await store.getTenant(b.tenant.id))!.site);
    const ctx = await withClinic(await cookieFor(a.login.id, a.tenant.id));
    // A request body naming another clinic is ignored: the clinic comes from the session.
    await studio.saveDraft(ctx, { ...ctx.tenant.site.draft, tagline: "Edited by A", tenantId: b.tenant.id, id: b.tenant.id });
    await studio.submitSite(ctx);
    expect(JSON.stringify((await store.getTenant(b.tenant.id))!.site)).toBe(before);
    expect((await store.getTenant(a.tenant.id))!.site.draft.tagline).toBe("Edited by A");
  });

  it("BR-53: a login in clinics A and B can reach both, but never C", async () => {
    const { a, b, c } = await setup();
    await admin.addLogin(b.tenant.id, a.login.email, "staff");
    const clinics = await studio.myClinics(a.login.id);
    expect(clinics.map((x) => x.id).sort()).toEqual([a.tenant.id, b.tenant.id].sort());
    expect(await status(withClinic(await cookieFor(a.login.id, b.tenant.id)))).toBe(200);
    expect(await status(withClinic(await cookieFor(a.login.id, c.tenant.id)))).toBe(404);
  });

  it("BR-54: removing a membership cuts access on the very next request, mid-session; other clinics keep working", async () => {
    const { a, b } = await setup();
    await admin.addLogin(b.tenant.id, a.login.email, "staff");
    const cookieB = await cookieFor(a.login.id, b.tenant.id);
    expect(await status(withClinic(cookieB))).toBe(200);
    await admin.removeLogin(b.tenant.id, a.login.id);
    expect(await status(withClinic(cookieB))).toBe(404); // same cookie, next request
    expect(await status(withClinic(await cookieFor(a.login.id, a.tenant.id)))).toBe(200);
  });

  it("BR-61: a suspended clinic can't be opened from any login; the login's other clinics still work", async () => {
    const { a, b } = await setup();
    await admin.addLogin(b.tenant.id, a.login.email, "staff");
    await admin.setSuspended(b.tenant.id, true);
    expect(await status(withClinic(await cookieFor(a.login.id, b.tenant.id)))).toBe(403);
    expect(await status(withClinic(await cookieFor(a.login.id, a.tenant.id)))).toBe(200);
  });

  it("a tampered or forged session cookie is refused", async () => {
    const { a } = await setup();
    const good = await cookieFor(a.login.id, a.tenant.id);
    expect(await status(withClinic(good.slice(0, -4) + "AAAA"))).toBe(401);
    expect(await status(withClinic(JSON.stringify({ loginId: a.login.id, tenantId: a.tenant.id })))).toBe(401);
    expect(await status(withClinic(undefined))).toBe(401);
  });
});

describe("where the rule lives (build check)", () => {
  const root = path.resolve(__dirname, "..");
  const walk = (d: string): string[] =>
    fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));

  it("every Studio API route goes through the clinic wall, except sign-in and password routes", () => {
    const PUBLIC = ["login", "logout", "password", "reset", "select"];
    const routes = walk(path.join(root, "src/app/api/studio")).filter((f) => f.endsWith("route.ts"));
    expect(routes.length).toBeGreaterThan(0);
    for (const f of routes) {
      const rel = path.relative(path.join(root, "src/app/api/studio"), f).split(path.sep)[0];
      const src = fs.readFileSync(f, "utf8");
      if (PUBLIC.includes(rel)) {
        // No clinic data at all on these routes; "select" may only open a clinic after a membership check.
        expect(src, f).not.toMatch(/listBookings|getBooking|saveTenant|site\.draft/);
        if (rel === "select") expect(src, f).toMatch(/getMembership\(login\.id, tenantId\)/);
      } else {
        expect(src, f).toMatch(/clinicRoute(<[^>]*>)?\(/);
      }
    }
  });

  it("every Studio page that shows clinic data goes through the clinic wall", () => {
    const pages = walk(path.join(root, "src/app/studio")).filter((f) => f.endsWith("page.tsx"));
    for (const f of pages) {
      const src = fs.readFileSync(f, "utf8");
      if (/store\.|ctx\.tenant|getTenant|myBookings/.test(src)) expect(src, f).toMatch(/clinicPage\(|loginPage\(|clinicAbilityPage\(/);
    }
    // Radana Clinic pages add the role check on top of the same wall.
    expect(fs.readFileSync(path.join(root, "src/lib/clinic/page.ts"), "utf8")).toMatch(/await clinicPage\(\)/);
  });

  it("BR-4: clinic logins never get AALY credentials; only the server store holds the AALY key", () => {
    const files = walk(path.join(root, "src")).filter((f) => /\.(ts|tsx)$/.test(f));
    const users = files.filter((f) => fs.readFileSync(f, "utf8").includes("AALY_SERVER_KEY")).map((f) => path.relative(root, f));
    expect(users.sort()).toEqual(["src/lib/store/aaly.ts", "src/lib/store/index.ts"]);
    for (const f of files) {
      const src = fs.readFileSync(f, "utf8");
      if (src.startsWith('"use client"')) expect(src, f).not.toMatch(/AALY_|aaly\.ts|lib\/store/);
    }
  });
});

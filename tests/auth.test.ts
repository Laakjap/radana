// Login code: lockout (BR-59, BR-6), single-use expiring links (BR-14, BR-15, BR-60),
// session expiry (BR-62), lowercase emails (BR-56), Ops two-step sign-in (BR-6).
import { describe, it, expect, beforeAll } from "vitest";
import { generateSecret, generate } from "otplib";
import { freshStore, approvedClinic, cookieFor, inspectStore } from "./helpers";
import { store } from "@/lib/store";
import { signIn, issueLink, checkLink, setPasswordWithLink, MAX_FAILED, LOCK_MINUTES } from "@/lib/auth/studio";
import { hashPassword } from "@/lib/auth/password";
import { openStudio, openOps, sealOps, sealStudio, STUDIO_TTL_S, OPS_TTL_S } from "@/lib/auth/session";
import { withClinic, requireStudioLogin } from "@/lib/auth/clinic-scope";
import { opsSignIn } from "@/lib/auth/ops";
import { HttpError } from "@/lib/auth/errors";
import * as admin from "@/lib/admin";

freshStore();
const PW = "correct horse battery";
const min = (n: number) => n * 60_000;

describe("Studio sign-in lockout (BR-59)", () => {
  it("five wrong passwords lock the login for 15 minutes, even with the right password", async () => {
    const { login } = await approvedClinic("Lock Dental");
    const t0 = new Date("2027-01-01T10:00:00Z");
    for (let i = 1; i < MAX_FAILED; i++) expect((await signIn(login.email, "wrong password!", t0)).ok).toBe(false);
    const fifth = await signIn(login.email, "wrong password!", t0);
    expect(fifth).toMatchObject({ ok: false, reason: "locked" });
    expect(await signIn(login.email, PW, new Date(t0.getTime() + min(LOCK_MINUTES - 1)))).toMatchObject({ ok: false, reason: "locked" });
    expect((await signIn(login.email, PW, new Date(t0.getTime() + min(LOCK_MINUTES) + 1000))).ok).toBe(true);
  });

  it("a successful sign-in clears earlier failures", async () => {
    const { login } = await approvedClinic("Reset Dental");
    const now = new Date();
    for (let i = 0; i < MAX_FAILED - 1; i++) await signIn(login.email, "nope nope nope", now);
    expect((await signIn(login.email, PW, now)).ok).toBe(true);
    for (let i = 0; i < MAX_FAILED - 1; i++) expect((await signIn(login.email, "nope nope nope", now)).ok).toBe(false);
    expect((await signIn(login.email, PW, now)).ok).toBe(true);
  });

  it("unknown emails and wrong passwords get the same message", async () => {
    const { login } = await approvedClinic("Same Dental");
    const a = await signIn("nobody@example.com", "whatever whatever");
    const b = await signIn(login.email, "whatever whatever");
    expect(a.ok || b.ok).toBe(false);
    if (!a.ok && !b.ok) expect(a.message).toBe(b.message);
  });

  it("BR-56: emails are stored lowercase; Dr.Rao@X.com and dr.rao@x.com are one login", async () => {
    const { login, tenant } = await approvedClinic("Case Dental", { email: "Dr.Rao@X.com" });
    expect(login.email).toBe("dr.rao@x.com");
    expect((await signIn("DR.RAO@x.COM", PW)).ok).toBe(true);
    const again = await admin.addLogin(tenant.id, "DR.rao@X.com", "staff");
    expect(again.login.id).toBe(login.id);
    expect(again.created).toBe(false);
  });
});

describe("setup and reset links", () => {
  it("BR-14: a setup link works once and lasts 7 days", async () => {
    const t = await admin.createClinic({ brandName: "Link Dental", registeredName: "Link", contactNumber: "9845011111", email: "a@link.in", location: "HSR Layout, Bengaluru", mapsLink: "https://maps.app.goo.gl/x" });
    const now = new Date("2027-02-01T00:00:00Z");
    const { token } = await admin.approveClinic(t.id, "", now);
    expect(token).toBeTruthy();
    expect(await checkLink(token!, new Date(now.getTime() + 6.9 * 86_400_000))).not.toBeNull();
    expect(await checkLink(token!, new Date(now.getTime() + 7 * 86_400_000 + 1000))).toBeNull();
    await setPasswordWithLink(token!, PW, new Date(now.getTime() + 86_400_000));
    await expect(setPasswordWithLink(token!, "another password 2", new Date(now.getTime() + 86_400_000))).rejects.toMatchObject({ status: 410 });
  });

  it("BR-15: reissuing a link kills every earlier unused link", async () => {
    const t = await admin.createClinic({ brandName: "Reissue Dental", registeredName: "R", contactNumber: "9845022222", email: "b@re.in", location: "HSR Layout, Bengaluru", mapsLink: "https://maps.app.goo.gl/x" });
    const first = (await admin.approveClinic(t.id, "")).token!;
    const login = (await store.getLoginByEmail("b@re.in"))!;
    const second = (await admin.reissueLink(t.id, login.id)).token;
    expect(await checkLink(first)).toBeNull();
    expect(await checkLink(second)).not.toBeNull();
    await expect(setPasswordWithLink(first, PW)).rejects.toMatchObject({ status: 410 });
  });

  it("BR-60: a reset link lasts 1 hour, works once, and a new one kills the old", async () => {
    const { login } = await approvedClinic("Hour Dental");
    const now = new Date("2027-03-01T09:00:00Z");
    const r1 = await issueLink(login.id, "reset", now);
    expect(await checkLink(r1, new Date(now.getTime() + min(59)))).not.toBeNull();
    expect(await checkLink(r1, new Date(now.getTime() + min(61)))).toBeNull();
    const r2 = await issueLink(login.id, "reset", now);
    expect(await checkLink(r1, now)).toBeNull();
    await setPasswordWithLink(r2, "brand new password", now);
    expect(await checkLink(r2, now)).toBeNull();
    expect((await signIn(login.email, "brand new password", now)).ok).toBe(true);
  });

  it("setting a new password ends every existing session of that login", async () => {
    const { login, tenant } = await approvedClinic("Ends Dental");
    const cookie = await cookieFor(login.id, tenant.id);
    expect((await withClinic(cookie)).tenant.id).toBe(tenant.id);
    await setPasswordWithLink(await issueLink(login.id, "reset"), "fresh password here");
    await expect(withClinic(cookie)).rejects.toMatchObject({ status: 401 });
  });

  it("only hashes of link tokens are stored", async () => {
    const { login } = await approvedClinic("Hash Dental");
    const token = await issueLink(login.id, "reset");
    const { dump } = await inspectStore();
    expect(dump).toContain(login.id);
    expect(dump).not.toContain(token);
  });
});

describe("session expiry (BR-62)", () => {
  it("a Studio session ends 12 hours after sign-in", async () => {
    const { login, tenant } = await approvedClinic("Clock Dental");
    const iat = Date.now();
    const c = await sealStudio({ loginId: login.id, sv: login.sessionVersion, tenantId: tenant.id, iat });
    expect(await openStudio(c, iat + (STUDIO_TTL_S - 60) * 1000)).not.toBeNull();
    expect(await openStudio(c, iat + (STUDIO_TTL_S + 1) * 1000)).toBeNull();
  });

  it("switching clinic re-seals the cookie but does not extend the 12 hours", async () => {
    const { login, tenant } = await approvedClinic("Switch Dental");
    const iat = Date.now() - (STUDIO_TTL_S + 5) * 1000; // signed in more than 12 hours ago
    const c = await sealStudio({ loginId: login.id, sv: login.sessionVersion, tenantId: tenant.id, iat });
    expect(await openStudio(c)).toBeNull();
    await expect(requireStudioLogin(c)).rejects.toBeInstanceOf(HttpError);
  });

  it("an Ops session ends after 8 hours", async () => {
    const iat = Date.now();
    const c = await sealOps({ ops: true, iat });
    expect(await openOps(c, iat + (OPS_TTL_S - 60) * 1000)).not.toBeNull();
    expect(await openOps(c, iat + (OPS_TTL_S + 1) * 1000)).toBeNull();
  });
});

describe("Ops sign-in (BR-6)", () => {
  let secret = "";
  beforeAll(async () => {
    secret = generateSecret();
    process.env.OPS_EMAIL = "ops@radana.in";
    process.env.OPS_PASSWORD_HASH = await hashPassword("ops password long");
    process.env.OPS_TOTP_SECRET = secret;
  });

  // Every Ops test runs on a fixed clock, with codes made for that same moment,
  // so nothing depends on where the real clock is within a 30-second step.
  const T = new Date("2027-04-01T10:00:10Z"); // 10 s into a 30 s step
  const at = (d: Date, s = 0) => new Date(d.getTime() + s * 1000);
  const codeAt = (d: Date) => generate({ secret, epoch: Math.floor(d.getTime() / 1000) });
  const wrong = (c: string) => c.replace(/^./, (x) => String((Number(x) + 1) % 10)); // never equal to c

  it("needs the password AND a valid authenticator code", async () => {
    const code = await codeAt(T);
    expect((await opsSignIn("ops@radana.in", "ops password long", wrong(code), T)).ok).toBe(false);
    expect((await opsSignIn("ops@radana.in", "wrong password", code, T)).ok).toBe(false);
    expect((await opsSignIn("ops@radana.in", "ops password long", code, T)).ok).toBe(true);
  });

  it("a code typed just as it changes still works; older codes and reused codes don't", async () => {
    const before = await codeAt(at(T, -11)); // made 1 s before the step boundary
    expect((await opsSignIn("ops@radana.in", "ops password long", before, at(T, -9))).ok).toBe(true); // checked 1 s after it
    expect((await opsSignIn("ops@radana.in", "ops password long", before, at(T, -8))).ok).toBe(false); // same code again: refused
    const old = await codeAt(at(T, -60)); // two steps back
    expect((await opsSignIn("ops@radana.in", "ops password long", old, T)).ok).toBe(false);
    const ahead = await codeAt(at(T, 30)); // a future code isn't accepted early
    expect((await opsSignIn("ops@radana.in", "ops password long", ahead, T)).ok).toBe(false);
  });

  it("five wrong attempts lock Ops sign-in for 15 minutes", async () => {
    for (let i = 0; i < 5; i++) await opsSignIn("ops@radana.in", "bad", "123456", T);
    expect((await opsSignIn("ops@radana.in", "ops password long", await codeAt(at(T, 600)), at(T, 600))).ok).toBe(false);
    expect((await opsSignIn("ops@radana.in", "ops password long", await codeAt(at(T, 960)), at(T, 960))).ok).toBe(true);
  });
});

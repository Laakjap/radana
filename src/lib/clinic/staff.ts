// The clinic owner manages their own team: reception, doctors, other owners and
// website-only staff. Each person gets their own login (never shared passwords).
import { notInDemo } from "../demo-guard";
import { store } from "../store";
import { DuplicateError } from "../store/errors";
import { HttpError } from "../auth/errors";
import { issueLink, normEmail, emailOk } from "../auth/studio";
import { audit, loginActor } from "../tenants";
import { appOrigin } from "../origin";
import type { ClinicContext } from "../auth/clinic-scope";
import type { MembershipRole } from "../types";
import { requireAbility, requireTool, treats, ROLE_LABEL } from "./access";

const ROLES: MembershipRole[] = ["owner", "reception", "doctor", "staff"];
const bad = (m: string): never => { throw new HttpError(422, m); };
const clean = (v: unknown, n: number) => String(v ?? "").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim().slice(0, n);

export async function listStaff(ctx: ClinicContext) {
  requireAbility(ctx, "settings");
  const ms = await store.listMembershipsForTenant(ctx.tenant.id);
  const out = [];
  for (const m of ms) {
    const l = await store.getLogin(m.loginId);
    if (l) out.push({ loginId: l.id, membershipId: m.id, name: l.name, email: l.email, role: m.role, ready: !!l.passwordHash, lastSignInAt: l.lastSignInAt, you: l.id === ctx.login.id });
  }
  const order = (r: MembershipRole) => ROLES.indexOf(r);
  return out.sort((a, b) => order(a.role) - order(b.role) || (a.name || a.email).localeCompare(b.name || b.email));
}

/** Doctors the desk can book with: doctors and owners (owners usually treat too). */
export async function treatingDoctors(ctx: ClinicContext) {
  requireTool(ctx);
  const ms = await store.listMembershipsForTenant(ctx.tenant.id);
  const out: { loginId: string; name: string }[] = [];
  for (const m of ms) {
    if (!treats(m.role)) continue;
    const l = await store.getLogin(m.loginId);
    if (l && l.status === "active") out.push({ loginId: l.id, name: l.name || l.email.split("@")[0] });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

/** Adds a person to the clinic. Emails them a setup link when they have no password yet; the link is also returned to share on WhatsApp. */
export async function inviteStaff(ctx: ClinicContext, input: { email?: unknown; name?: unknown; role?: unknown }, now = new Date()) {
  requireAbility(ctx, "settings");
  await notInDemo(ctx.tenant.id, "Adding people");
  const email = normEmail(String(input.email ?? ""));
  const name = String(input.name ?? "").replace(/<[^>]*>/g, "").trim().slice(0, 60);
  const role = String(input.role ?? "") as MembershipRole;
  if (!emailOk(email)) bad("Enter a valid email.");
  if (!name) bad("Enter their name.");
  if (!ROLES.includes(role)) bad("Choose a role.");
  let login = await store.getLoginByEmail(email);
  if (!login) {
    try {
      login = await store.createLogin({ email, name, passwordHash: "", status: "active", failedAttempts: 0, lockedUntil: null, sessionVersion: 1, lastSignInAt: null });
    } catch (e) {
      if (!(e instanceof DuplicateError)) throw e;
      login = await store.getLoginByEmail(email);
    }
  } else if (!login.name) {
    login = await store.updateLogin(login.id, { name });
  }
  if (!login) throw new HttpError(500, "Couldn't create the login. Try again.");
  if (await store.getMembership(login.id, ctx.tenant.id)) bad("This person already has access. Change their role in the list instead.");
  try {
    await store.addMembership({ loginId: login.id, tenantId: ctx.tenant.id, role });
  } catch (e) {
    if (!(e instanceof DuplicateError)) throw e;
  }
  let link: string | null = null;
  if (!login.passwordHash) {
    const token = await issueLink(login.id, "setup", now);
    link = `${appOrigin()}/studio/setup#${token}`;
    await store.sendEmail("studio_invite", email, { clinic: ctx.tenant.brandName || ctx.tenant.registeredName, role: ROLE_LABEL[role].toLowerCase() }, { link });
  }
  await audit(ctx.tenant.id, loginActor(ctx.login), `Added ${email} as ${ROLE_LABEL[role].toLowerCase()}`);
  return { loginId: login.id, link };
}

async function ownersLeft(tenantId: string, excludingLoginId: string) {
  return (await store.listMembershipsForTenant(tenantId)).filter((m) => m.role === "owner" && m.loginId !== excludingLoginId).length;
}

export async function changeRole(ctx: ClinicContext, loginId: string, roleIn: unknown) {
  requireAbility(ctx, "settings");
  await notInDemo(ctx.tenant.id, "Changing roles");
  const role = String(roleIn) as MembershipRole;
  if (!ROLES.includes(role)) bad("Choose a role.");
  const m = await store.getMembership(loginId, ctx.tenant.id);
  if (!m) throw new HttpError(404, "Not found.");
  if (m.role === role) return;
  if (m.role === "owner" && !(await ownersLeft(ctx.tenant.id, loginId))) bad("A clinic needs at least one owner.");
  // Memberships have no update: replace it (the login keeps its password and sessions).
  await store.removeMembership(m.id);
  await store.addMembership({ loginId, tenantId: ctx.tenant.id, role });
  const l = await store.getLogin(loginId);
  await audit(ctx.tenant.id, loginActor(ctx.login), `Changed ${l?.email ?? "a login"} to ${ROLE_LABEL[role].toLowerCase()}`);
}

export async function renameStaff(ctx: ClinicContext, loginId: string, nameIn: unknown) {
  requireAbility(ctx, "settings");
  await notInDemo(ctx.tenant.id, "Renaming people");
  const name = clean(nameIn, 80);
  if (!name) bad("Enter a name.");
  if (!(await store.getMembership(loginId, ctx.tenant.id))) throw new HttpError(404, "Not found.");
  const l = await store.updateLogin(loginId, { name });
  await audit(ctx.tenant.id, loginActor(ctx.login), `Renamed ${l?.email ?? "a login"} to ${name}`);
}

export async function removeStaff(ctx: ClinicContext, loginId: string) {
  requireAbility(ctx, "settings");
  await notInDemo(ctx.tenant.id, "Removing people");
  if (loginId === ctx.login.id) bad("You can't remove yourself.");
  const m = await store.getMembership(loginId, ctx.tenant.id);
  if (!m) return;
  if (m.role === "owner" && !(await ownersLeft(ctx.tenant.id, loginId))) bad("A clinic needs at least one owner.");
  await store.removeMembership(m.id);
  const l = await store.getLogin(loginId);
  await audit(ctx.tenant.id, loginActor(ctx.login), `Removed ${l?.email ?? "a login"} from this clinic`);
}

/** A new setup link for someone who hasn't set their password yet (earlier links stop working). */
export async function resendInvite(ctx: ClinicContext, loginId: string, now = new Date()) {
  requireAbility(ctx, "settings");
  await notInDemo(ctx.tenant.id, "Sending invites");
  const m = await store.getMembership(loginId, ctx.tenant.id);
  const l = m ? await store.getLogin(loginId) : null;
  if (!m || !l) throw new HttpError(404, "Not found.");
  if (l.passwordHash) bad("They have already set a password. They can use 'Forgot password' on the sign-in page.");
  const token = await issueLink(l.id, "setup", now);
  const link = `${appOrigin()}/studio/setup#${token}`;
  await store.sendEmail("studio_invite", l.email, { clinic: ctx.tenant.brandName || ctx.tenant.registeredName, role: ROLE_LABEL[m.role].toLowerCase() }, { link });
  await audit(ctx.tenant.id, loginActor(ctx.login), `Sent a new setup link to ${l.email}`);
  return { link };
}

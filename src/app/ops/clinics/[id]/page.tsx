import Link from "next/link";
import { planLabel, PLANS, inr } from "@/lib/plans";
import type { Plan } from "@/lib/types";
import { notFound } from "next/navigation";
import { store } from "@/lib/store";
import ClinicBillingTab from "@/components/ops/ClinicBillingTab";
import OpsShell, { STATUS_PILL, STATUS_LABEL } from "@/components/ops/Shell";
import OneTimeLink from "@/components/ops/OneTimeLink";
import SiteEditor from "@/components/site/SiteEditor";
import { onboardingChecks, siteChecks } from "@/lib/checks";
import { publicName } from "@/lib/tenants";
import { ROOT_DOMAIN } from "@/lib/site-defaults";
import { listClinicLogins, CARE_ITEMS, monthOf } from "@/lib/admin";
import { readFlash } from "@/lib/auth/flash";
import { requireOps } from "@/lib/auth/ops";
import * as A from "../../actions";

export const dynamic = "force-dynamic";

const TABS = [
  ["overview", "Overview"], ["logins", "Studio logins"], ["website", "Website and SEO"], ["plan", "Plan and address"], ["billing", "Billing and usage"],
  ["bookings", "Booking requests"], ["care", "Care checklist"], ["activity", "Activity"],
] as const;
const CARE_LABEL = { none: "No care plan", basic: "Basic care", growth: "Growth care" } as const;
const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "—");

function Checks({ list }: { list: ReturnType<typeof siteChecks> }) {
  return (
    <ul className="divide-y divide-line-soft text-sm">
      {list.map((k) => (
        <li key={k.label} className="flex justify-between gap-3 py-2">
          <span>{k.label}</span>
          <span className={`text-right font-semibold ${k.ok ? "text-navy-deep" : k.severity === "block" ? "text-danger-text" : "text-gold-text"}`}>{k.ok ? "OK" : k.detail}</span>
        </li>
      ))}
    </ul>
  );
}

const Hidden = ({ id }: { id: string }) => <input type="hidden" name="id" value={id} />;

export default async function ClinicDetail({ params, searchParams }: { params: { id: string }; searchParams: { tab?: string; error?: string } }) {
  await requireOps();
  const t = await store.getTenant(params.id);
  if (!t) notFound();
  const tab = searchParams.tab || "overview";
  const flash = await readFlash(t.id);
  const liveUrl = t.domain.customDomain && t.domain.customVerified ? `https://${t.domain.customDomain}` : `https://${t.domain.subdomain}.${ROOT_DOMAIN}`;
  const testPath = `/sites/${t.domain.subdomain}`;
  const isLive = t.status === "approved" && t.modules.website && !!t.site.published && !t.site.offline;
  const sChecks = siteChecks(t.site.draft);
  const [logins, bookings, activity, versions, care] = await Promise.all([
    tab === "logins" ? listClinicLogins(t.id) : [],
    tab === "bookings" ? store.listBookings({ tenantId: t.id }) : [],
    tab === "activity" ? store.listAudit({ tenantId: t.id }) : [],
    tab === "website" ? store.listVersions(t.id) : [],
    tab === "care" ? store.listCareChecks({ tenantId: t.id }) : [],
  ]);
  const thisMonth = monthOf(new Date());

  return (
    <OpsShell active="/ops/clinics">
      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <Link href="/ops/clinics" className="text-sm text-muted no-underline">← Clinics</Link>
            <h1 className="mt-1 font-serif text-3xl">{publicName(t)}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted">
              <span className={`pill ${STATUS_PILL[t.status]}`}>{STATUS_LABEL[t.status]}</span>
              <span>{planLabel(t.plan)} plan</span>
              <span className={t.terms?.acceptedAt ? "" : "text-gold-text"}>{t.terms?.acceptedAt ? `Terms v${t.terms.version} accepted ${new Date(t.terms.acceptedAt).toLocaleDateString("en-IN")} by ${t.terms.acceptedBy}` : "Terms not accepted yet"}</span>
              {t.carePlan !== "none" && <span className="pill bg-gold-tint text-gold-text">{CARE_LABEL[t.carePlan].toUpperCase()}</span>}
              {t.dantyaInterest && <span className="pill bg-navy-tint text-navy-deep">DANTYA INTEREST</span>}
              <span className="font-medium">{t.domain.subdomain ? `${t.domain.subdomain}.${ROOT_DOMAIN}` : "no subdomain"}</span>
              <span>· {t.source === "ops" ? "added in Ops" : "self onboarding"}</span>
            </div>
          </div>
          {isLive && <a href={testPath} target="_blank" rel="noopener" className="btn-ghost">Open live site ↗</a>}
        </div>

        <nav className="flex flex-wrap gap-2" aria-label="Clinic sections">
          {TABS.map(([k, l]) => (
            <Link key={k} href={`/ops/clinics/${t.id}?tab=${k}`} className={`rounded-full border px-4 py-2 text-sm font-semibold no-underline ${tab === k ? "border-navy bg-navy text-white" : "border-line bg-white text-[#0F2A5C]"}`}>
              {l}{k === "website" && t.site.pendingReview ? " •" : ""}
            </Link>
          ))}
        </nav>
        {searchParams.error && <p role="alert" className="rounded-xl bg-danger-tint p-3 text-sm text-danger-text">{searchParams.error}</p>}
        {flash && <OneTimeLink flash={flash} clinicName={publicName(t)} />}

        {tab === "overview" && (
          <div className="grid gap-5 lg:grid-cols-[1fr_380px]">
            <form action={A.saveOnboardingFields} className="card grid gap-3 p-6 sm:grid-cols-2">
              <Hidden id={t.id} />
              <h2 className="font-serif text-xl sm:col-span-2">Clinic details</h2>
              {([["registeredName", "Registered name"], ["brandName", "Name patients know"], ["contactNumber", "Phone"], ["email", "Email (becomes the owner login)"], ["location", "Area, city"], ["mapsLink", "Google Maps link"]] as const).map(([k, l]) => (
                <div key={k}><label className="label" htmlFor={k}>{l}</label><input id={k} name={k} defaultValue={t[k]} className="field" /></div>
              ))}
              <button className="btn-ghost sm:col-span-2 sm:justify-self-start">Save details</button>
            </form>

            <div className="card p-6">
              <h2 className="mb-2 font-serif text-xl">Review</h2>
              <Checks list={onboardingChecks(t)} />
              {["pending_review"].includes(t.status) && (
                <form className="mt-4 flex flex-col gap-3">
                  <Hidden id={t.id} />
                  <label className="label" htmlFor="note">Note to the clinic</label>
                  <textarea id="note" name="note" className="field" placeholder="Required for 'Request changes'" />
                  <div className="flex flex-wrap gap-2">
                    <button formAction={A.approve} className="btn-primary">Approve and create Studio login</button>
                    <button formAction={A.requestChanges} className="btn-ghost">Request changes</button>
                    <button formAction={A.reject} className="btn-danger">Reject</button>
                  </div>
                </form>
              )}
              {t.status === "draft" && <p className="mt-3 text-sm text-muted">The clinic hasn&apos;t submitted onboarding yet.</p>}
              {t.status === "changes_requested" && <p className="mt-3 text-sm text-muted">Waiting for the clinic to resubmit.</p>}
              {t.reviewNote && <p className="mt-3 rounded-xl bg-paper p-3 text-sm text-body">Last note: {t.reviewNote}</p>}
            </div>
          </div>
        )}

        {tab === "logins" && (
          <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
            <div className="card p-5 text-sm lg:col-span-2">
              <p className="font-semibold text-ink">Everyone signs in at radana.in/studio with their own email.</p>
              {t.modules.tool ? (
                <p className="mt-1 text-body">
                  <strong>Owner</strong> lands on Overview and can also open the Reception desk, every Doctor&apos;s list, Website and Team.{" "}
                  <strong>Reception</strong> lands on the Reception desk (no clinical notes). <strong>Doctor</strong> lands on their own list and visit notes.{" "}
                  {(["reception", "doctor"] as const).filter((r) => !logins.some((l) => l.membership.role === r)).length > 0 && (
                    <span className="text-gold-text">Missing: {(["reception", "doctor"] as const).filter((r) => !logins.some((l) => l.membership.role === r)).join(" and ")} login. The owner can add them in Team and settings, or add them here.</span>
                  )}
                </p>
              ) : (
                <p className="mt-1 text-body">This clinic is on {planLabel(t.plan)}: Studio is the website editor only. The Reception desk and Doctor screens come with Pro or Advanced. <Link href={`/ops/clinics/${t.id}?tab=plan`}>Change plan</Link></p>
              )}
            </div>
            <div className="card overflow-x-auto">
              <table className="w-full min-w-[560px] text-sm">
                <thead><tr className="border-b border-line-soft text-left text-xs font-bold text-muted"><th className="p-4">LOGIN</th><th className="p-4">ROLE</th><th className="p-4">STATE</th><th className="p-4"></th></tr></thead>
                <tbody>
                  {logins.length === 0 && <tr><td colSpan={4} className="p-6 text-muted">No Studio logins yet. Approving the clinic creates the owner login.</td></tr>}
                  {logins.map(({ membership: m, login: l }) => (
                    <tr key={m.id} className="border-b border-paper">
                      <td className="p-4">{l.email}</td>
                      <td className="p-4 capitalize">{m.role}</td>
                      <td className="p-4 text-muted">{!l.hasPassword ? "Setup link sent, password not set" : l.lockedUntil && new Date(l.lockedUntil) > new Date() ? "Locked for a few minutes" : `Last sign-in ${fmt(l.lastSignInAt)}`}</td>
                      <td className="p-4">
                        <div className="flex flex-wrap justify-end gap-2">
                          <form action={A.reissueLink}><Hidden id={t.id} /><input type="hidden" name="loginId" value={l.id} /><button className="btn-ghost py-1.5">{l.hasPassword ? "Send password link" : "Reissue link"}</button></form>
                          <form action={A.removeLogin}><Hidden id={t.id} /><input type="hidden" name="loginId" value={l.id} /><button className="btn-danger py-1.5">Remove</button></form>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <form action={A.addLogin} className="card flex flex-col gap-3 p-6">
              <Hidden id={t.id} />
              <h2 className="font-serif text-xl">Add a login</h2>
              <p className="text-sm text-body">If the email already has a Studio login it simply gains this clinic. Otherwise you get a one-time setup link to send.</p>
              <div><label className="label" htmlFor="le">Email</label><input id="le" name="email" type="email" required className="field" /></div>
              <div><label className="label" htmlFor="lr">Role</label><select id="lr" name="role" className="field" defaultValue={t.modules.tool ? "reception" : "staff"}><option value="owner">Owner (everything)</option>{t.modules.tool && <option value="reception">Reception (desk, bills, patients)</option>}{t.modules.tool && <option value="doctor">Doctor (own list, visit notes)</option>}<option value="staff">Website only</option></select></div>
              <button className="btn-primary self-start" disabled={t.status !== "approved" && t.status !== "suspended"}>Add login</button>
            </form>
          </div>
        )}

        {tab === "website" && (
          <div className="flex flex-col gap-5">
            <div className="card flex flex-wrap items-center justify-between gap-4 p-5">
              <div className="flex flex-col gap-1 text-sm">
                <span><strong>Live:</strong> {isLive ? <a href={testPath} target="_blank" rel="noopener">{liveUrl}</a> : t.site.offline && t.site.published ? "taken offline" : "not live"}</span>
                <span className="text-muted">{t.site.publishedAt ? `Version ${t.site.version} published ${fmt(t.site.publishedAt)}` : "Never published"}{t.site.pendingReview ? " · clinic submitted changes for review" : ""}</span>
                <span className="text-muted">{sChecks.filter((c) => !c.ok && c.severity === "block").length} blocking issue(s), {sChecks.filter((c) => !c.ok && c.severity === "warn").length} warning(s) in the draft</span>
              </div>
              <div className="flex flex-wrap gap-2">
                <form action={A.newPreviewLink}><Hidden id={t.id} /><button className="btn-ghost">New preview link</button></form>
                <form action={A.publish}><Hidden id={t.id} /><button className="btn-primary">Publish draft</button></form>
                {isLive && <form action={A.unpublish}><Hidden id={t.id} /><button className="btn-danger">Take offline</button></form>}
              </div>
            </div>
            <div className="card p-5"><h2 className="mb-2 font-serif text-xl">Draft checks</h2><Checks list={sChecks} /></div>
            <SiteEditor initial={t.site.draft} saveUrl={`/api/ops/tenants/${t.id}/site`} uploadUrl={`/api/ops/tenants/${t.id}/media`} aiUrl={`/api/ops/tenants/${t.id}/ai-write`} previewUrl={`/ops/clinics/${t.id}/preview`} audience="ops" />
            {versions.length > 0 && (
              <div className="card p-5">
                <h2 className="mb-2 font-serif text-xl">Published versions (last 20)</h2>
                <ul className="divide-y divide-line-soft text-sm">
                  {versions.map((v) => (
                    <li key={v.id} className="flex items-center justify-between gap-3 py-2">
                      <span>Version {v.version} · {fmt(v.publishedAt)} · by {v.publishedBy}{v.version === t.site.version && isLive ? " · live" : ""}</span>
                      <form action={A.restore}><Hidden id={t.id} /><input type="hidden" name="versionId" value={v.id} /><button className="text-sm font-semibold text-navy">Copy into draft</button></form>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {tab === "plan" && (
          <div className="grid gap-5 lg:grid-cols-2">
            <form action={A.savePlan} className="card flex flex-col gap-4 p-6">
              <Hidden id={t.id} />
              <h2 className="font-serif text-xl">Plan and modules</h2>
              <p className="text-xs text-muted">Labels only in v1: nothing is billed from here.</p>
              <div><label className="label" htmlFor="plan">Plan</label><select id="plan" name="plan" defaultValue={t.plan} className="field">{(Object.keys(PLANS) as Plan[]).filter((p) => PLANS[p].sold || p === t.plan).map((p) => <option key={p} value={p}>{planLabel(p)}{PLANS[p].priceInr ? ` · ${inr(PLANS[p].priceInr!)}/mo` : ""}</option>)}</select></div>
              <div><label className="label" htmlFor="care">Care plan</label><select id="care" name="carePlan" defaultValue={t.carePlan} className="field"><option value="none">None</option><option value="basic">Basic: hosting, SSL, edits on request</option><option value="growth">Growth: Basic + monthly SEO check and report</option></select></div>
              <fieldset className="flex flex-col gap-2 text-sm">
                <legend className="label">Modules</legend>
                <label className="flex items-center gap-2"><input type="checkbox" name="website" defaultChecked={t.modules.website} /> Website</label>
                <label className="flex items-center gap-2"><input type="checkbox" name="tool" defaultChecked={t.modules.tool} /> Radana Clinic: reception, doctor and owner logins (3 chairs; Growth = no chair limit until plans v2)</label>
                <label className="flex items-center gap-2"><input type="checkbox" name="voice" defaultChecked={t.modules.voice} /> Dantya voice (on/off switch; no live calling in v1)</label>
              </fieldset>
              <button className="btn-primary self-start">Save plan</button>
            </form>

            <form action={A.saveDomain} className="card flex flex-col gap-4 p-6">
              <Hidden id={t.id} />
              <h2 className="font-serif text-xl">Web address</h2>
              <div>
                <label className="label" htmlFor="sub">Free address</label>
                <div className="flex items-center gap-2"><input id="sub" name="subdomain" defaultValue={t.domain.subdomain} className="field" /><span className="text-sm text-muted">.{ROOT_DOMAIN}</span></div>
                <p className="mt-1 text-xs text-muted">The old address stops working at once and is held for 6 months before anyone else can use it.</p>
              </div>
              <div>
                <label className="label" htmlFor="cd">Clinic&apos;s own domain (optional)</label>
                <input id="cd" name="customDomain" defaultValue={t.domain.customDomain} placeholder="www.clinicname.in" className="field" />
                <p className="mt-1 text-xs text-muted">The clinic adds a CNAME record for www pointing to cname.vercel-dns.com (Vercel shows the exact records).</p>
              </div>
              {t.domain.customDomain && (
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="customVerified" defaultChecked={t.domain.customVerified} /> DNS verified in Vercel (the domain serves the site)</label>
              )}
              <button className="btn-primary self-start">Save address</button>
            </form>

            <form action={A.setSuspended} className="card flex items-center justify-between gap-4 p-6 lg:col-span-2">
              <Hidden id={t.id} />
              <input type="hidden" name="suspend" value={t.status === "suspended" ? "0" : "1"} />
              <p className="text-sm text-body">{t.status === "suspended" ? "Suspended: the website shows 'not available', Studio is closed, all data is kept." : "Suspend for non-payment: the website shows 'not available' and Studio closes. All data is kept."}</p>
              <button className={t.status === "suspended" ? "btn-primary" : "btn-danger"} disabled={!["approved", "suspended"].includes(t.status)}>{t.status === "suspended" ? "Reinstate" : "Suspend"}</button>
            </form>
          </div>
        )}

        {tab === "bookings" && (
          <div className="card overflow-x-auto">
            <table className="w-full min-w-[820px] text-sm">
              <thead><tr className="border-b border-line-soft text-left text-xs font-bold text-muted"><th className="p-4">RECEIVED</th><th className="p-4">PATIENT</th><th className="p-4">NEEDS</th><th className="p-4">PREFERRED TIME</th><th className="p-4">STATUS</th><th className="p-4"></th></tr></thead>
              <tbody>
                {bookings.length === 0 && <tr><td colSpan={6} className="p-6 text-muted">No booking requests from the website yet.</td></tr>}
                {bookings.map((b) => (
                  <tr key={b.id} className="border-b border-paper align-top">
                    <td className="p-4 text-muted">{fmt(b.receivedAt)}</td>
                    <td className="p-4"><strong>{b.name}</strong><div><a href={`tel:${b.phone}`}>{b.phone}</a></div>{b.message && <div className="mt-1 text-muted">{b.message}</div>}</td>
                    <td className="p-4">{b.need || "—"}</td>
                    <td className="p-4">{b.preferredTime || "—"}</td>
                    <td className="p-4">
                      <form action={A.setBookingStatus} className="flex items-center gap-2">
                        <Hidden id={t.id} /><input type="hidden" name="bookingId" value={b.id} />
                        <select name="status" defaultValue={b.status} aria-label="Status" className="field py-1.5"><option value="new">New</option><option value="contacted">Contacted</option><option value="booked">Booked</option><option value="closed">Closed</option></select>
                        <button className="btn-ghost py-1.5">Save</button>
                      </form>
                    </td>
                    <td className="p-4">
                      <form action={A.eraseBooking}><Hidden id={t.id} /><input type="hidden" name="bookingId" value={b.id} /><button className="text-xs font-semibold text-danger-text">Erase now</button></form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="p-4 text-xs text-muted">Requests are erased automatically 12 months after they arrive. &quot;Erase now&quot; is for a patient who asks; to erase one patient everywhere use <Link href="/ops/patients">Find a patient</Link>.</p>
          </div>
        )}

        {tab === "care" && (
          <div className="flex flex-col gap-5">
            {t.carePlan !== "growth" ? (
              <p className="card p-6 text-sm text-body">Monthly checklists are for Growth care clinics only. This clinic is on: {CARE_LABEL[t.carePlan]}.</p>
            ) : (
              !care.some((c) => c.month === thisMonth) && (
                <form action={A.startCareCheck} className="card flex items-center justify-between gap-4 p-6">
                  <Hidden id={t.id} />
                  <p className="text-sm text-body">No checklist for {thisMonth.slice(0, 7)} yet.</p>
                  <button className="btn-primary">Start this month&apos;s checklist</button>
                </form>
              )
            )}
            {care.map((c) => {
              const overdue = c.status === "open" && c.month < thisMonth;
              return (
                <form key={c.id} action={A.saveCareCheck} className="card flex flex-col gap-3 p-6">
                  <Hidden id={t.id} /><input type="hidden" name="checkId" value={c.id} />
                  <div className="flex items-center justify-between">
                    <h2 className="font-serif text-xl">{new Date(c.month).toLocaleDateString("en-IN", { month: "long", year: "numeric" })}</h2>
                    <span className={`pill ${c.status === "done" ? "bg-navy-tint text-navy-deep" : overdue ? "bg-danger-tint text-danger-text" : "bg-gold-tint text-gold-text"}`}>{c.status === "done" ? "DONE" : overdue ? "OVERDUE" : "OPEN"}</span>
                  </div>
                  {CARE_ITEMS.map(([k, l]) => (
                    <label key={k} className="flex items-center gap-2 text-sm"><input type="checkbox" name={k} defaultChecked={!!c.items[k]} /> {l}</label>
                  ))}
                  <textarea name="notes" defaultValue={c.notes} className="field" placeholder="Notes" aria-label="Notes" />
                  <div className="flex gap-2">
                    <button name="done" value="0" className="btn-ghost">Save</button>
                    <button name="done" value="1" className="btn-primary">Save and mark done</button>
                  </div>
                </form>
              );
            })}
          </div>
        )}

        {tab === "billing" && <ClinicBillingTab t={t} />}

        {tab === "activity" && (
          <div className="card p-5">
            <ul className="divide-y divide-line-soft text-sm">
              {activity.length === 0 && <li className="py-2 text-muted">Nothing yet.</li>}
              {activity.map((a) => (
                <li key={a.id} className="flex justify-between gap-4 py-2.5"><span><strong>{a.actorLabel}</strong> · {a.action}</span><span className="whitespace-nowrap text-muted">{fmt(a.at)}</span></li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </OpsShell>
  );
}

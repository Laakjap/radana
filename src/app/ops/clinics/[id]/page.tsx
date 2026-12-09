import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { store } from "@/lib/store";
import OpsShell, { STATUS_PILL, STATUS_LABEL } from "@/components/ops/Shell";
import SiteEditor from "@/components/site/SiteEditor";
import { onboardingChecks, siteChecks } from "@/lib/checks";
import { publicName } from "@/lib/tenants";
import { ROOT_DOMAIN } from "@/lib/site-defaults";
import * as A from "../../actions";

export const dynamic = "force-dynamic";

const TABS = [["overview", "Overview"], ["website", "Website and SEO"], ["plan", "Plan and domain"], ["bookings", "Booking requests"], ["activity", "Activity"]] as const;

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

export default async function ClinicDetail({ params, searchParams }: { params: { id: string }; searchParams: { tab?: string; error?: string } }) {
  const t = await store.getTenant(params.id);
  if (!t) notFound();
  const tab = searchParams.tab || "overview";
  const h = headers();
  const origin = `${h.get("x-forwarded-proto") || "http"}://${h.get("host")}`;
  const studioLink = `${origin}/studio/${t.studioToken}`;
  const previewLink = `${origin}/sites/${t.domain.subdomain}?preview=${t.site.previewToken}`;
  const liveUrl = t.domain.customDomain && t.domain.customVerified ? `https://${t.domain.customDomain}` : `https://${t.domain.subdomain}.${ROOT_DOMAIN}`;
  const localLive = `${origin}/sites/${t.domain.subdomain}`;
  const waNumber = t.contactNumber.replace(/\D/g, "").replace(/^(\d{10})$/, "91$1");
  const waText = encodeURIComponent(`Hi, your clinic is approved on Radana. Use this private link to set up your website (please don't share it): ${studioLink}`);
  const bookings = tab === "bookings" ? await store.listBookings(t.id) : [];
  const activity = tab === "activity" ? await store.listAudit(t.id) : [];
  const sChecks = siteChecks(t.site.draft);

  return (
    <OpsShell active="/ops">
      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <Link href="/ops" className="text-sm text-muted no-underline">← Clinics</Link>
            <h1 className="mt-1 font-serif text-3xl">{publicName(t)}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted">
              <span className={`pill ${STATUS_PILL[t.status]}`}>{STATUS_LABEL[t.status]}</span>
              <span className="uppercase">{t.plan} plan</span>
              {t.carePlan && <span className="pill bg-gold-tint text-gold-text">CARE PLAN</span>}
              <span className="font-serif">{t.domain.subdomain ? `${t.domain.subdomain}.${ROOT_DOMAIN}` : "no subdomain yet"}</span>
            </div>
          </div>
          {t.site.published && <a href={localLive} target="_blank" rel="noopener" className="btn-ghost">Open live site ↗</a>}
        </div>

        <nav className="flex flex-wrap gap-2" aria-label="Clinic sections">
          {TABS.map(([k, l]) => (
            <Link key={k} href={`/ops/clinics/${t.id}?tab=${k}`} className={`rounded-full border px-4 py-2 text-sm font-semibold no-underline ${tab === k ? "border-navy bg-navy text-white" : "border-line bg-white text-[#181B1F]"}`}>
              {l}{k === "website" && t.site.pendingReview ? " •" : ""}
            </Link>
          ))}
        </nav>
        {searchParams.error && <p className="rounded-xl bg-danger-tint p-3 text-sm text-danger-text">{searchParams.error}</p>}

        {tab === "overview" && (
          <div className="grid gap-5 lg:grid-cols-[1fr_380px]">
            <form action={A.saveOnboardingFields} className="card grid gap-3 p-6 sm:grid-cols-2">
              <input type="hidden" name="id" value={t.id} />
              <h2 className="font-serif text-xl sm:col-span-2">Clinic details</h2>
              {([["registeredName", "Registered name"], ["brandName", "Name patients know"], ["contactNumber", "Phone"], ["email", "Email"], ["location", "Area, city"], ["mapsLink", "Google Maps link"]] as const).map(([k, l]) => (
                <div key={k}><label className="label" htmlFor={k}>{l}</label><input id={k} name={k} defaultValue={t[k]} className="field" /></div>
              ))}
              <button className="btn-ghost sm:col-span-2 sm:justify-self-start">Save details</button>
            </form>

            <div className="flex flex-col gap-5">
              <div className="card p-6">
                <h2 className="mb-2 font-serif text-xl">Review</h2>
                <Checks list={onboardingChecks(t)} />
                {["draft", "pending_review", "changes_requested"].includes(t.status) && (
                  <form className="mt-4 flex flex-col gap-3">
                    <input type="hidden" name="id" value={t.id} />
                    <label className="label" htmlFor="note">Note to the clinic</label>
                    <textarea id="note" name="note" className="field" placeholder="Required for 'Request changes'" />
                    <div className="flex flex-wrap gap-2">
                      <button formAction={A.approve} className="btn-primary">Approve and issue Studio link</button>
                      <button formAction={A.requestChanges} className="btn-ghost">Request changes</button>
                      <button formAction={A.reject} className="btn-danger">Reject</button>
                    </div>
                  </form>
                )}
                {t.reviewNote && <p className="mt-3 rounded-xl bg-paper p-3 text-sm text-body">Last note: {t.reviewNote}</p>}
              </div>

              {t.status === "approved" && (
                <div className="card flex flex-col gap-3 p-6">
                  <h2 className="font-serif text-xl">Studio link for the clinic</h2>
                  <p className="text-sm text-body">Private link where the clinic builds and edits its website. Anyone with it can edit, so send it only to the owner.</p>
                  <input readOnly value={studioLink} aria-label="Studio link" className="field font-mono text-xs" />
                  <div className="flex flex-wrap gap-2">
                    {waNumber.length >= 12 && <a href={`https://wa.me/${waNumber}?text=${waText}`} target="_blank" rel="noopener" className="btn-primary">Send on WhatsApp</a>}
                    <a href={studioLink} target="_blank" rel="noopener" className="btn-ghost">Open Studio as clinic</a>
                  </div>
                  <form action={A.rotateLinks}><input type="hidden" name="id" value={t.id} /><button className="text-xs font-semibold text-danger-text">Link leaked? Issue new links</button></form>
                </div>
              )}
            </div>
          </div>
        )}

        {tab === "website" && (
          <div className="flex flex-col gap-5">
            <div className="card flex flex-wrap items-center justify-between gap-4 p-5">
              <div className="flex flex-col gap-1 text-sm">
                <span><strong>Live:</strong> {t.site.published ? <a href={localLive} target="_blank" rel="noopener">{liveUrl}</a> : "not published"}</span>
                <span className="text-muted">{t.site.versions[0] ? `Last published ${new Date(t.site.versions[0].publishedAt).toLocaleString("en-IN")} by ${t.site.versions[0].publishedBy}` : "Never published"}{t.site.pendingReview ? " · clinic submitted changes for review" : ""}</span>
                <span className="text-muted">{sChecks.filter((c) => !c.ok && c.severity === "block").length} blocking issue(s), {sChecks.filter((c) => !c.ok && c.severity === "warn").length} warning(s) in the draft</span>
              </div>
              <div className="flex flex-wrap gap-2">
                <a href={previewLink} target="_blank" rel="noopener" className="btn-ghost">Preview draft ↗</a>
                <form action={A.publish}><input type="hidden" name="id" value={t.id} /><button className="btn-primary">Publish draft</button></form>
                {t.site.published && <form action={A.unpublish}><input type="hidden" name="id" value={t.id} /><button className="btn-danger">Take offline</button></form>}
              </div>
            </div>
            <SiteEditor initial={t.site.draft} saveUrl={`/api/ops/tenants/${t.id}/site`} previewUrl={previewLink} audience="ops" />
            {t.site.versions.length > 0 && (
              <div className="card p-5">
                <h2 className="mb-2 font-serif text-xl">Published versions</h2>
                <ul className="divide-y divide-line-soft text-sm">
                  {t.site.versions.map((v, i) => (
                    <li key={v.id} className="flex items-center justify-between gap-3 py-2">
                      <span>{new Date(v.publishedAt).toLocaleString("en-IN")} · by {v.publishedBy}{i === 0 && t.site.published ? " · live" : ""}</span>
                      <form action={A.restore}><input type="hidden" name="id" value={t.id} /><input type="hidden" name="versionId" value={v.id} /><button className="text-sm font-semibold text-navy">Copy into draft</button></form>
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
              <input type="hidden" name="id" value={t.id} />
              <h2 className="font-serif text-xl">Plan and modules</h2>
              <div><label className="label" htmlFor="plan">Plan</label><select id="plan" name="plan" defaultValue={t.plan} className="field"><option value="core">Core · ₹1,999/mo</option><option value="ai">AI · ₹3,999/mo</option></select></div>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="carePlan" defaultChecked={t.carePlan} /> Website care plan (you maintain content and SEO, monthly report)</label>
              <fieldset className="flex flex-col gap-2 text-sm">
                <legend className="label">Modules</legend>
                <label className="flex items-center gap-2"><input type="checkbox" name="website" defaultChecked={t.modules.website} /> Website</label>
                <label className="flex items-center gap-2"><input type="checkbox" name="tool" defaultChecked={t.modules.tool} /> Clinic tool (Phase 3)</label>
                <label className="flex items-center gap-2"><input type="checkbox" name="voice" defaultChecked={t.modules.voice} /> Dantya voice (Phase 4)</label>
              </fieldset>
              <button className="btn-primary self-start">Save plan</button>
            </form>

            <form action={A.saveDomain} className="card flex flex-col gap-4 p-6">
              <input type="hidden" name="id" value={t.id} />
              <h2 className="font-serif text-xl">Web address</h2>
              <div>
                <label className="label" htmlFor="sub">Free address</label>
                <div className="flex items-center gap-2"><input id="sub" name="subdomain" defaultValue={t.domain.subdomain} className="field" /><span className="font-serif text-sm text-muted">.{ROOT_DOMAIN}</span></div>
              </div>
              <div>
                <label className="label" htmlFor="cd">Clinic&apos;s own domain (optional)</label>
                <input id="cd" name="customDomain" defaultValue={t.domain.customDomain} placeholder="www.clinicname.in" className="field" />
                <p className="mt-1 text-xs text-muted">The clinic adds a CNAME record for www pointing to cname.vercel-dns.com (Vercel shows the exact records). The clinic should own the domain.</p>
              </div>
              {t.domain.customDomain && (
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="customVerified" defaultChecked={t.domain.customVerified} /> DNS verified in Vercel (domain is live)</label>
              )}
              <button className="btn-primary self-start">Save address</button>
            </form>

            <form action={A.setSuspended} className="card flex items-center justify-between gap-4 p-6 lg:col-span-2">
              <input type="hidden" name="id" value={t.id} />
              <input type="hidden" name="suspend" value={t.status === "suspended" ? "0" : "1"} />
              <p className="text-sm text-body">{t.status === "suspended" ? "Suspended: website offline, all data kept." : "Suspend for non-payment: website goes offline, all data is kept."}</p>
              <button className={t.status === "suspended" ? "btn-primary" : "btn-danger"} disabled={!["approved", "suspended"].includes(t.status)}>{t.status === "suspended" ? "Reactivate" : "Suspend"}</button>
            </form>
          </div>
        )}

        {tab === "bookings" && (
          <div className="card overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead><tr className="border-b border-line-soft text-left text-xs font-bold text-muted"><th className="p-4">WHEN</th><th className="p-4">PATIENT</th><th className="p-4">NEEDS</th><th className="p-4">PREFERRED TIME</th><th className="p-4">STATUS</th></tr></thead>
              <tbody>
                {bookings.length === 0 && <tr><td colSpan={5} className="p-6 text-muted">No booking requests from the website yet.</td></tr>}
                {bookings.map((b) => (
                  <tr key={b.id} className="border-b border-paper">
                    <td className="p-4 text-muted">{new Date(b.createdAt).toLocaleString("en-IN")}</td>
                    <td className="p-4"><strong>{b.name}</strong><div><a href={`tel:${b.phone}`}>{b.phone}</a></div></td>
                    <td className="p-4">{b.need}</td>
                    <td className="p-4">{b.preferredTime || "—"}</td>
                    <td className="p-4">
                      <form action={A.setBookingStatus} className="flex items-center gap-2">
                        <input type="hidden" name="id" value={t.id} /><input type="hidden" name="bookingId" value={b.id} />
                        <select name="status" defaultValue={b.status} aria-label="Status" className="field py-1.5"><option value="new">New</option><option value="contacted">Contacted</option><option value="booked">Booked</option><option value="closed">Closed</option></select>
                        <button className="btn-ghost py-1.5">Save</button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === "activity" && (
          <div className="card p-5">
            <ul className="divide-y divide-line-soft text-sm">
              {activity.length === 0 && <li className="py-2 text-muted">Nothing yet.</li>}
              {activity.map((a) => (
                <li key={a.id} className="flex justify-between gap-4 py-2.5"><span><strong className="capitalize">{a.actor}</strong> · {a.action}</span><span className="whitespace-nowrap text-muted">{new Date(a.at).toLocaleString("en-IN")}</span></li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </OpsShell>
  );
}

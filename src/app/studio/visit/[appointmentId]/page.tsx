import { clinicAbilityPage } from "@/lib/clinic/page";
import { openVisit, aiNotesStatus } from "@/lib/clinic/visits";
import { ageOf, genderShort } from "@/lib/clinic/patients";
import { formatRupees } from "@/lib/clinic/settings";
import { istParts, dayLabel, clock } from "@/lib/clinic/time";
import { store } from "@/lib/store";
import { HttpError } from "@/lib/auth/errors";
import Shell from "@/components/clinic/Shell";
import VisitClient from "@/components/clinic/VisitClient";
import { featureOn } from "@/lib/features";
import { listTemplates, medicineNames, getDoctorDetails, rxText, rxWhatsAppLink } from "@/lib/clinic/rx";
import StudioMessage from "@/components/studio/Message";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false }, title: "Visit · Radana Clinic" };

export default async function VisitPage({ params }: { params: { appointmentId: string } }) {
  const { ctx, error, canSwitch } = await clinicAbilityPage("clinical");
  if (!ctx) return <StudioMessage title="Not available">{error}</StudioMessage>;
  let opened;
  try { opened = await openVisit(ctx, params.appointmentId); } catch (e) {
    if (e instanceof HttpError) return <StudioMessage title="Can't open this visit">{e.message} <p className="mt-4"><a href="/studio/doctor">Back to my list</a></p></StudioMessage>;
    throw e;
  }
  const { visit: v, appointment: a, patient: p } = opened;
  const [prices, ai, past, rxOn] = await Promise.all([store.clinic.listPriceItems(ctx.tenant.id), aiNotesStatus(ctx), store.clinic.listPatientVisits(p.id), featureOn("prescriptions")]);
  // Prescription (feature switch "prescriptions"): the doctor's templates, the clinic's medicine names, the signing doctor's details.
  const rxDoctorId = v.doctorLoginId ?? ctx.login.id;
  const [templates, medicines, rxDoctor, rxDoctorLogin] = rxOn
    ? await Promise.all([listTemplates(ctx), medicineNames(ctx), getDoctorDetails(ctx.tenant.id, rxDoctorId), store.getLogin(rxDoctorId)])
    : [[], [], null, null];
  const signed = v.status === "signed";
  const rxLines = v.notes.rx ?? [];
  const clinicName = ctx.tenant.site.published?.displayName || ctx.tenant.brandName;
  const last = past.find((x) => x.id !== v.id && x.status === "signed");
  const t = istParts(a.start);
  const age = ageOf(p);
  return (
    <Shell ctx={ctx} active="doctor" guide="visit" canSwitch={canSwitch}>
      <div className="flex flex-col gap-5">
        <a href="/studio/doctor" className="text-sm">← My list</a>
        <div className="card flex flex-wrap items-start justify-between gap-3 p-5">
          <div className="flex flex-col gap-1">
            <h1 className="font-serif text-3xl">{p.name} <span className="text-lg text-muted">{[age, genderShort(p.gender)].filter(Boolean).join(" ")}</span></h1>
            <span className="text-sm text-body">{p.code} · {dayLabel(t.date)} {clock(t.time)}{a.reason ? ` · ${a.reason}` : ""}</span>
            <span className={`text-sm ${p.medicalAlerts ? "font-semibold text-danger-text" : "text-muted"}`}>{p.medicalAlerts ? `Medical alert: ${p.medicalAlerts}` : "Medical alerts: none recorded"}</span>
          </div>
          <div className="flex max-w-md flex-col gap-2 text-sm">
            {last && <span className="rounded-xl bg-paper px-3 py-2 text-body">Last visit {new Date(last.createdAt).toLocaleDateString("en-IN")}: {last.notes.diagnosis || last.notes.doneToday || "notes on file"}{last.plan ? ` · Plan: ${last.plan}` : ""}</span>}
            <a className="btn-ghost self-start" href={`/studio/patients/${p.id}`}>Past visits</a>
          </div>
        </div>
        <VisitClient
          visitId={v.id} signed={v.status === "signed"} aiOn={ai.on} aiLeft={Math.max(0, ai.limit - ai.used)} aiLimit={ai.limit} transcriptChars={v.transcript.length}
          notes={v.notes} teeth={v.teeth} plan={v.plan} nextVisit={v.nextVisit} deskNote={v.deskNote}
          items={v.items.map((i) => ({ priceItemId: i.priceItemId, name: i.name, rupees: formatRupees(Math.round(i.pricePaise * i.qty * (1 + i.taxPct / 100))), qty: i.qty, tooth: i.tooth }))}
          isOwner={ctx.membership.role === "owner"}
          rx={{
            on: rxOn, lines: rxLines, alerts: p.medicalAlerts, templates, medicines, doctor: rxDoctor,
            defaultName: rxDoctorLogin?.name || "",
            printHref: signed && rxLines.length ? `/studio/rx/${v.id}` : null,
            whatsappHref: signed && rxLines.length ? rxWhatsAppLink(p.phone, rxText(clinicName, v, p, rxDoctor)) : null,
          }}
          prices={prices.filter((x) => x.active).map((x) => ({ id: x.id, name: x.name, category: x.category, rupees: formatRupees(x.pricePaise) }))}
        />
      </div>
    </Shell>
  );
}

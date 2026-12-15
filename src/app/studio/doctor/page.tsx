import { clinicAbilityPage } from "@/lib/clinic/page";
import { dayView, STATUS_LABEL } from "@/lib/clinic/desk";
import { treatingDoctors } from "@/lib/clinic/staff";
import { clock, dayLabel } from "@/lib/clinic/time";
import Shell from "@/components/clinic/Shell";
import AutoRefresh from "@/components/clinic/AutoRefresh";
import StudioMessage from "@/components/studio/Message";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false }, title: "Doctor · Radana Clinic" };

// The doctor's day: their own patients (plus anyone booked with "any doctor").
// "Call to chair" opens the visit screen (notes, AI notes, send to reception).
// Owners see every doctor's list (default: all), with one tap to narrow to a doctor.
export default async function DoctorToday({ searchParams }: { searchParams: { doctor?: string } }) {
  const { ctx, error, canSwitch } = await clinicAbilityPage("clinical");
  if (!ctx) return <StudioMessage title="Not available">{error}</StudioMessage>;
  const owner = ctx.membership.role === "owner";
  const [day, doctors] = await Promise.all([dayView(ctx), owner ? treatingDoctors(ctx) : Promise.resolve([])]);
  const pick = owner ? (searchParams.doctor && (searchParams.doctor === "none" || doctors.some((d) => d.loginId === searchParams.doctor)) ? searchParams.doctor : "all") : ctx.login.id;
  const docName = (id: string | null) => (id ? doctors.find((d) => d.loginId === id)?.name ?? "" : "Any doctor");
  const live = day.appointments.filter((a) => a.status !== "cancelled");
  const mine = pick === "all" ? live : pick === "none" ? live.filter((a) => !a.doctorLoginId) : live.filter((a) => a.doctorLoginId === pick || !a.doctorLoginId);
  const title = !owner ? "My list" : pick === "all" ? "All doctors" : pick === "none" ? "Not assigned" : docName(pick);
  const chair = (id: string | null) => day.chairs.find((c) => c.id === id)?.name ?? "";
  const waiting = mine.filter((a) => a.status === "checked_in").length;
  return (
    <Shell ctx={ctx} active="doctor" canSwitch={canSwitch}>
      <AutoRefresh />
      <div className="flex flex-col gap-5">
        <div>
          <h1 className="font-serif text-3xl">{title} · {dayLabel(day.date)}</h1>
          <p className="text-sm text-body">{mine.length} patients · {waiting} waiting · {mine.filter((a) => a.status === "done").length} done</p>
        </div>
        {owner && (
          <nav className="flex flex-wrap gap-2" aria-label="Whose list">
            {([["all", "All doctors"], ...doctors.map((d) => [d.loginId, d.loginId === ctx.login.id ? `${d.name} · you` : d.name]), ["none", "Not assigned"]] as [string, string][]).map(([k, l]) => (
              <a key={k} href={`/studio/doctor?doctor=${k}`} aria-current={pick === k ? "page" : undefined}
                className={`rounded-full border px-3.5 py-1.5 text-sm no-underline ${pick === k ? "border-ink bg-ink text-white" : "border-line bg-white text-body"}`}>{l}</a>
            ))}
          </nav>
        )}
        {mine.length === 0 && <p className="card p-5 text-body">{owner ? "No patients on this list today." : "No patients booked with you today."}</p>}
        <div className="flex flex-col gap-3">
          {mine.map((a) => (
            <div key={a.id} className={`card flex flex-wrap items-center justify-between gap-3 p-4 ${a.status === "in_chair" ? "border-2 border-gold-light" : ""}`}>
              <div className="flex flex-col gap-1">
                <span className="text-lg font-semibold">{a.patient?.name} <span className="text-sm font-normal text-muted">{a.patient?.code}</span></span>
                <span className="text-sm text-body">{clock(a.time)} · {a.minutes} min{chair(a.chairId) ? ` · ${chair(a.chairId)}` : ""}{a.reason ? ` · ${a.reason}` : ""}{owner && pick === "all" ? ` · ${docName(a.doctorLoginId)}` : ""}</span>
                {a.patient?.medicalAlerts && <span className="text-sm font-semibold text-danger-text">Alert: {a.patient.medicalAlerts}</span>}
                <span className="pill self-start bg-paper-soft text-body">{STATUS_LABEL[a.status]}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {a.patient && <a className="btn-ghost" href={`/studio/patients/${a.patient.id}`}>Record</a>}
                {(a.status === "checked_in" || a.status === "booked") && <a className="btn-primary" href={`/studio/visit/${a.id}`}>Call to chair</a>}
                {a.status === "in_chair" && <a className="btn-primary" href={`/studio/visit/${a.id}`}>Open visit</a>}
                {a.status === "done" && <a className="btn-ghost" href={`/studio/visit/${a.id}`}>Notes</a>}
              </div>
            </div>
          ))}
        </div>
      </div>
    </Shell>
  );
}

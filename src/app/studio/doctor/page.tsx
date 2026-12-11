import { clinicAbilityPage } from "@/lib/clinic/page";
import { dayView, STATUS_LABEL } from "@/lib/clinic/desk";
import { clock, dayLabel } from "@/lib/clinic/time";
import Shell from "@/components/clinic/Shell";
import StatusButtons from "@/components/clinic/StatusButtons";
import AutoRefresh from "@/components/clinic/AutoRefresh";
import StudioMessage from "@/components/studio/Message";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false }, title: "My list · Radana Clinic" };

// The doctor's day: their own patients (plus anyone booked with "any doctor").
// Visit notes with AI and "send to reception" come in part B (docs/CLINIC-V1-PLAN.md).
export default async function DoctorToday() {
  const { ctx, error, canSwitch } = await clinicAbilityPage("clinical");
  if (!ctx) return <StudioMessage title="Not available">{error}</StudioMessage>;
  const day = await dayView(ctx);
  const mine = day.appointments.filter((a) => a.status !== "cancelled" && (a.doctorLoginId === ctx.login.id || !a.doctorLoginId));
  const chair = (id: string | null) => day.chairs.find((c) => c.id === id)?.name ?? "";
  const waiting = mine.filter((a) => a.status === "checked_in").length;
  return (
    <Shell ctx={ctx} active="doctor" canSwitch={canSwitch}>
      <AutoRefresh />
      <div className="flex flex-col gap-5">
        <div>
          <h1 className="font-serif text-3xl">My list · {dayLabel(day.date)}</h1>
          <p className="text-sm text-body">{mine.length} patients · {waiting} waiting · {mine.filter((a) => a.status === "done").length} done</p>
        </div>
        {mine.length === 0 && <p className="card p-5 text-body">No patients booked with you today.</p>}
        <div className="flex flex-col gap-3">
          {mine.map((a) => (
            <div key={a.id} className={`card flex flex-wrap items-center justify-between gap-3 p-4 ${a.status === "in_chair" ? "border-2 border-gold-light" : ""}`}>
              <div className="flex flex-col gap-1">
                <span className="text-lg font-semibold">{a.patient?.name} <span className="text-sm font-normal text-muted">{a.patient?.code}</span></span>
                <span className="text-sm text-body">{clock(a.time)} · {a.minutes} min{chair(a.chairId) ? ` · ${chair(a.chairId)}` : ""}{a.reason ? ` · ${a.reason}` : ""}</span>
                {a.patient?.medicalAlerts && <span className="text-sm font-semibold text-danger-text">Alert: {a.patient.medicalAlerts}</span>}
                <span className="pill self-start bg-paper-soft text-body">{STATUS_LABEL[a.status]}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {a.patient && <a className="btn-ghost" href={`/studio/patients/${a.patient.id}`}>Record</a>}
                {(a.status === "checked_in" || a.status === "booked") && <StatusButtons id={a.id} actions={[["in_chair", "Call to chair", "primary"]]} />}
                {a.status === "in_chair" && <StatusButtons id={a.id} actions={[["done", "Finish visit", "primary"]]} />}
              </div>
            </div>
          ))}
        </div>
      </div>
    </Shell>
  );
}

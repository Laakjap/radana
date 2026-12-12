import { clinicAbilityPage } from "@/lib/clinic/page";
import { dayView, openRequests, requestSourceLabel } from "@/lib/clinic/desk";
import { addDays, dayLabel, istDate } from "@/lib/clinic/time";
import Shell from "@/components/clinic/Shell";
import TodayClient from "@/components/clinic/TodayClient";
import StudioMessage from "@/components/studio/Message";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false }, title: "Today · Radana Clinic" };

export default async function Today({ searchParams }: { searchParams: { date?: string } }) {
  const { ctx, error, canSwitch } = await clinicAbilityPage("desk");
  if (!ctx) return <StudioMessage title="Not available">{error}</StudioMessage>;
  const [day, requests] = await Promise.all([dayView(ctx, searchParams.date), openRequests(ctx)]);
  return (
    <Shell ctx={ctx} active="today" canSwitch={canSwitch}>
      <TodayClient
        date={day.date} today={istDate()} label={dayLabel(day.date)} prev={addDays(day.date, -1)} next={addDays(day.date, 1)}
        chairs={day.chairs.map((c) => ({ id: c.id, name: c.name }))} doctors={day.doctors}
        appts={day.appointments.map((a) => ({ id: a.id, time: a.time, minutes: a.minutes, chairId: a.chairId, doctorLoginId: a.doctorLoginId, reason: a.reason, status: a.status, source: a.source, checkedInAt: a.checkedInAt, patient: a.patient }))}
        requests={requests.map((b) => ({ id: b.id, name: b.name, phone: b.phone, need: b.need, when: b.preferredTime, source: requestSourceLabel(b), at: b.receivedAt }))}
      />
    </Shell>
  );
}

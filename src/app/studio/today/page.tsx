import { clinicAbilityPage } from "@/lib/clinic/page";
import { dayView, openRequests, requestSourceLabel } from "@/lib/clinic/desk";
import { addDays, clock, dayLabel, istDate, istParts } from "@/lib/clinic/time";
import { handoffs } from "@/lib/clinic/visits";
import { formatRupees } from "@/lib/clinic/settings";
import { reminderMessage, whatsappLink } from "@/lib/clinic/billing";
import { openUrgent } from "@/lib/dantya/urgent";
import { isDemoTenant } from "@/lib/demo-guard";
import Shell from "@/components/clinic/Shell";
import TodayClient from "@/components/clinic/TodayClient";
import StudioMessage from "@/components/studio/Message";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false }, title: "Today · Radana Clinic" };

export default async function Today({ searchParams }: { searchParams: { date?: string } }) {
  const { ctx, error, canSwitch } = await clinicAbilityPage("desk");
  if (!ctx) return <StudioMessage title="Not available">{error}</StudioMessage>;
  const [day, requests, sent, urgent, demo] = await Promise.all([dayView(ctx, searchParams.date), openRequests(ctx), handoffs(ctx), openUrgent(ctx), isDemoTenant(ctx.tenant.id)]);
  const today = istDate();
  return (
    <Shell ctx={ctx} active="today" canSwitch={canSwitch}>
      <TodayClient
        urgent={urgent.map((u) => ({ id: u.id, at: clock(istParts(u.at).time), sign: u.sign, name: u.name, phoneEnds: u.phoneEnds }))} refreshSeconds={demo ? 10 : 60}
        date={day.date} today={today} label={dayLabel(day.date)} prev={addDays(day.date, -1)} next={addDays(day.date, 1)}
        chairs={day.chairs.map((c) => ({ id: c.id, name: c.name }))} doctors={day.doctors}
        appts={day.appointments.map((a) => ({ id: a.id, time: a.time, minutes: a.minutes, chairId: a.chairId, doctorLoginId: a.doctorLoginId, reason: a.reason, status: a.status, source: a.source, checkedInAt: a.checkedInAt, patient: a.patient, remindUrl: a.status === "booked" && a.patient?.phone ? whatsappLink(a.patient.phone, reminderMessage(ctx.tenant, a.patient.name, a)) : null }))}
        handoffs={sent.map((h) => ({
          id: h.id, sentAt: h.sentAt, doctor: h.doctor, doctorLoginId: h.doctorLoginId, deskNote: h.deskNote, total: formatRupees(h.totalPaise),
          items: h.items.map((i) => ({ name: i.name, qty: i.qty, tooth: i.tooth, rupees: formatRupees(Math.round(i.pricePaise * i.qty * (1 + i.taxPct / 100))) })),
          nextVisit: h.nextVisit, nextDate: h.nextVisit ? addDays(today, h.nextVisit.inDays) : null, patient: h.patient,
        }))}
        requests={requests.map((b) => ({ id: b.id, name: b.name, phone: b.phone, need: b.need, when: b.preferredTime, source: requestSourceLabel(b), at: b.receivedAt }))}
      />
    </Shell>
  );
}

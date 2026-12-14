import { Logo } from "./Brand";
// The homepage's product picture: Radana's real Today screen, drawn in HTML with a sample clinic.
// Keep it in step with src/app/studio/today (calendar by chair, statuses, sources).

const CHAIRS = [
  {
    name: "Chair 1",
    slots: [
      ["10:00", "Asha R.", "RCT · session 2", "In chair", "bg-navy-tint border-navy text-navy-deep"],
      ["11:30", "Vikram S.", "Scaling", "Booked · website", "bg-white border-line text-ink"],
      ["12:15", "Meera K.", "Crown fitting", "Booked", "bg-white border-line text-ink"],
    ],
  },
  {
    name: "Chair 2",
    slots: [
      ["10:15", "Rahul P.", "Tooth pain", "Waiting · walk-in", "bg-gold-tint border-gold text-gold-text"],
      ["11:00", "Lakshmi N.", "Check-up", "Done · ₹500 paid", "bg-paper border-line text-body"],
      ["12:30", "Arjun M.", "Implant consult", "Booked · phone", "bg-white border-line text-ink"],
    ],
  },
] as const;

export default function ProductShot() {
  return (
    <figure className="m-0 min-w-0" aria-label="Radana's Today screen for reception, with a sample clinic">
      <div className="overflow-hidden rounded-2xl border border-line-soft bg-white shadow-[0_40px_90px_-30px_rgba(31,95,204,0.75)] ring-1 ring-white/10">
        <div className="flex items-center gap-1.5 border-b border-line-soft bg-paper px-4 py-2.5">
          <span className="h-2.5 w-2.5 rounded-full bg-line" /><span className="h-2.5 w-2.5 rounded-full bg-line" /><span className="h-2.5 w-2.5 rounded-full bg-line" />
          <span className="ml-3 text-xs text-muted">radana.in/studio/today</span>
        </div>
        <div className="flex">
          <div className="hidden w-40 shrink-0 flex-col gap-1 bg-ink p-3 text-[13px] text-mist sm:flex">
            <span className="px-2 pb-3"><Logo dark size={19} href={null} /></span>
            <span className="rounded-md bg-ink-soft px-2 py-1.5 text-white">Today</span>
            {["My patients", "Patients", "Bills and dues", "Website", "Settings"].map((x) => <span key={x} className="px-2 py-1.5">{x}</span>)}
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-3 p-4">
            <div className="flex items-baseline justify-between gap-2">
              <strong className="font-serif text-lg">Today · Smile Care</strong>
              <span className="text-xs text-muted">Mon 14 Dec</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {[["Booked", "12"], ["Waiting", "1"], ["Collected", "₹8,400"]].map(([l, v]) => (
                <div key={l} className="rounded-lg border border-line-soft p-2.5"><div className="text-[11px] text-muted">{l}</div><div className="text-lg font-semibold tabular-nums">{v}</div></div>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {CHAIRS.map((c) => (
                <div key={c.name} className="flex min-w-0 flex-col gap-2">
                  <span className="text-xs font-bold uppercase tracking-wide text-muted">{c.name}</span>
                  {c.slots.map(([t, who, what, status, cls]) => (
                    <div key={t} className={`rounded-lg border-l-[3px] border p-2 text-[12px] leading-snug ${cls}`}>
                      <div className="flex justify-between gap-1"><strong>{t} · {who}</strong></div>
                      <div className="truncate">{what}</div>
                      <div className="truncate font-semibold">{status}</div>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      <figcaption className="pt-3 text-center text-xs text-[#A9BCD6]">The reception’s Today screen, with a sample clinic</figcaption>
    </figure>
  );
}

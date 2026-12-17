/* eslint-disable @next/next/no-img-element */
// Renders a clinic website from structured SiteContent in one of three
// templates. Pure markup (server-renderable); the booking form is the only
// client component. Same component powers the live site, Studio preview and
// onboarding preview, so what the clinic previews is exactly what goes live.
import type { SiteContent, Doctor } from "@/lib/types";
import BookingForm from "./BookingForm";
import { onAccent } from "@/lib/color";
import { PRIVACY_URL, TERMS_URL } from "@/lib/legal";

type Props = { content: SiteContent; siteKey: string; preview?: boolean };

const initials = (n: string) => n.replace(/^dr\.?\s*/i, "").split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase();

function Img({ src, alt, className, fallback, style }: { src: string; alt: string; className: string; fallback: React.ReactNode; style?: React.CSSProperties }) {
  return src ? <img src={src} alt={alt} className={`${className} object-cover`} loading="lazy" /> : <div className={className} style={style}>{fallback}</div>;
}

const visitSteps = [
  ["Book or walk in", "Online, on WhatsApp, by phone, or just come by."],
  ["Consultation", "The doctor examines and explains what they see."],
  ["Your plan, your choice", "Options and costs up front. Tests only if needed."],
  ["Treatment and follow-up", "Reminders on WhatsApp for every next visit."],
];

export default function SiteRenderer(props: Props) {
  return <Template {...props} />;
}

function Template(props: Props) {
  const t = props.content.template;
  if (t === "modern") return <Modern {...props} />;
  if (t === "warm") return <Warm {...props} />;
  if (t === "premium") return <Premium {...props} />;
  if (t === "specialist") return <Specialist {...props} />;
  if (t === "multibranch") return <MultiBranch {...props} />;
  return <Classic {...props} />;
}

/* ---------------- Classic ---------------- */
function Classic({ content: c, siteKey, preview }: Props) {
  const a = c.brandColor || "#1F5F8B";
  const specialists = c.doctors.filter((d) => d.role === "specialist");
  const consultants = c.doctors.filter((d) => d.role === "consultant");
  return (
    <div className="min-h-screen bg-[#FBFAF7] font-sans text-[#1B2328]">
      <div className="bg-[#1B2328] text-[13px] text-[#E9EEF1]">
        <div className="mx-auto flex max-w-[1200px] flex-wrap justify-between gap-2 px-6 py-2">
          <span>{c.hours}{c.sundayRule ? ` · ${c.sundayRule}` : ""}</span>
          <span>
            {c.phone && <a href={`tel:${c.phone}`} className="text-inherit no-underline">Call {c.phone}</a>}
            {c.showDantyaLine && " · answered 24/7"}
          </span>
        </div>
      </div>
      <header className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-6 py-5">
        <div className="flex items-center gap-3">
          <Img src={c.logoUrl} alt={`${c.displayName} logo`} className="flex h-11 w-11 items-center justify-center rounded-xl text-sm font-bold" style={{ background: a, color: onAccent(a) }} fallback={initials(c.displayName)} />
          <span className="font-serif text-[22px] font-semibold">{c.displayName}</span>
        </div>
        <nav className="flex flex-wrap items-center gap-5 text-[15px] font-medium">
          <a href="#services" className="text-[#1B2328] no-underline">Services</a>
          <a href="#about" className="text-[#1B2328] no-underline">About</a>
          {c.doctors.length > 0 && <a href="#team" className="text-[#1B2328] no-underline">Doctors</a>}
          <a href="#contact" className="text-[#1B2328] no-underline">Contact</a>
          <a href="#book" className="rounded-full px-4 py-2.5 no-underline" style={{ background: a, color: onAccent(a) }}>Book a visit</a>
        </nav>
      </header>
      <section className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-10 px-6 pb-16 pt-10">
        <div className="flex min-w-0 flex-[1_1_460px] flex-col gap-4">
          <h1 className="font-serif text-4xl font-semibold leading-[1.08] sm:text-[54px]">{c.tagline}</h1>
          {c.about && <p className="line-clamp-3 text-lg leading-relaxed text-[#4B575E]">{c.about}</p>}
          <div className="flex flex-wrap gap-3">
            <a href="#book" className="rounded-full px-6 py-3.5 font-semibold no-underline" style={{ background: a, color: onAccent(a) }}>Book a visit</a>
            {c.phone && <a href={`tel:${c.phone}`} className="rounded-full border border-[#C9D0D4] px-6 py-3.5 font-semibold text-[#1B2328] no-underline">Call the clinic</a>}
          </div>
          <span className="text-sm text-[#5B6870]">{[c.area, c.city].filter(Boolean).join(", ")}</span>
        </div>
        <Img src={c.heroImageUrl} alt={`${c.displayName} clinic`} className="flex h-[340px] min-w-0 flex-[1_1_460px] items-center justify-center rounded-3xl bg-[#E7ECEF] text-[#5B6870]" fallback="Clinic photo" />
      </section>

      <section id="services" className="border-y border-[#E6E2DA] bg-white">
        <div className="mx-auto flex max-w-[1200px] flex-col gap-6 px-6 py-14">
          <h2 className="font-serif text-4xl font-semibold">Services</h2>
          <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(240px,1fr))]">
            {c.services.map((s) => (
              <div key={s.id} className="flex flex-col gap-2 rounded-2xl border border-[#E6E2DA] p-5">
                <h3 className="font-serif text-[19px] font-semibold">{s.title}</h3>
                <p className="text-sm leading-relaxed text-[#4B575E]">{s.short}</p>
                {s.priceFrom && <span className="text-sm font-semibold" style={{ color: a }}>From ₹{s.priceFrom}</span>}
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="about" className="mx-auto flex max-w-[1200px] flex-col gap-6 px-6 py-14">
        {c.about && (<><h2 className="font-serif text-4xl font-semibold">About us</h2><p className="max-w-3xl whitespace-pre-line text-[17px] leading-relaxed text-[#4B575E]">{c.about}</p></>)}
        <h3 className="pt-2 font-serif text-2xl font-semibold">How a visit works</h3>
        <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(220px,1fr))]">
          {visitSteps.map(([h, p], i) => (
            <div key={h} className="flex flex-col gap-1.5"><strong>{i + 1} · {h}</strong><span className="text-sm text-[#4B575E]">{p}</span></div>
          ))}
        </div>
      </section>

      {c.doctors.length > 0 && (
        <section id="team" className="border-y border-[#E6E2DA] bg-white">
          <div className="mx-auto flex max-w-[1200px] flex-col gap-6 px-6 py-14">
            <h2 className="font-serif text-4xl font-semibold">Our doctors</h2>
            <DoctorGrid doctors={[...specialists, ...consultants]} accent={a} />
          </div>
        </section>
      )}

      <StoriesFaqGallery c={c} accent={a} serif />

      <section id="book" className="mx-auto flex max-w-[1200px] flex-wrap gap-8 px-6 py-14">
        <div id="contact" className="flex min-w-0 flex-[1_1_340px] flex-col gap-3">
          <h2 className="font-serif text-4xl font-semibold">Book a visit</h2>
          <ContactBlock c={c} accent={a} />
        </div>
        <div className="min-w-0 flex-[1_1_480px] rounded-3xl border border-[#E6E2DA] bg-white p-6">
          <BookingForm siteKey={siteKey} mode={c.bookingMode} phone={c.phone} whatsapp={c.whatsapp} clinicName={c.displayName} services={c.services} accent={a} preview={preview} />
        </div>
      </section>
      <Footer c={c} />
    </div>
  );
}

/* ---------------- Modern ---------------- */
function Modern({ content: c, siteKey, preview }: Props) {
  const a = c.brandColor || "#0E9F8E";
  return (
    <div className="min-h-screen bg-[#0E1A24] font-sans text-[#E8F1F4]">
      <header className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-6 py-5">
        <div className="flex items-center gap-3">
          <Img src={c.logoUrl} alt={`${c.displayName} logo`} className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#1C2C3A] text-sm font-bold" fallback={initials(c.displayName)} />
          <strong className="text-[19px] tracking-tight">{c.displayName}</strong>
        </div>
        <nav className="flex flex-wrap items-center gap-5 text-sm text-[#A9BCC7]">
          <a href="#services" className="text-inherit no-underline">Treatments</a>
          {c.doctors.length > 0 && <a href="#team" className="text-inherit no-underline">Doctors</a>}
          <a href="#contact" className="text-inherit no-underline">Contact</a>
          <a href="#book" className="rounded-lg px-4 py-2.5 font-bold no-underline" style={{ background: a, color: onAccent(a) }}>Book</a>
        </nav>
      </header>
      <section className="mx-auto flex max-w-[1200px] flex-col gap-6 px-6 pb-16 pt-12">
        <span className="self-start rounded-full border border-[#23485A] px-3 py-1.5 text-xs font-bold tracking-[0.08em]" style={{ color: a }}>
          {c.services.slice(0, 3).map((s) => s.title.toUpperCase()).join(" · ")}
        </span>
        <h1 className="max-w-4xl text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-[60px]">{c.tagline}</h1>
        {c.about && <p className="line-clamp-3 max-w-2xl text-lg leading-relaxed text-[#A9BCC7]">{c.about}</p>}
        <div className="flex flex-wrap gap-3">
          <a href="#book" className="rounded-xl px-6 py-3.5 font-bold no-underline" style={{ background: a, color: onAccent(a) }}>Book a consultation</a>
          {c.phone && <a href={`tel:${c.phone}`} className="rounded-xl border border-[#23485A] px-6 py-3.5 font-semibold text-[#E8F1F4] no-underline">{c.showDantyaLine ? "Call · answered 24/7" : `Call ${c.phone}`}</a>}
        </div>
        <Img src={c.heroImageUrl} alt={`${c.displayName} clinic`} className="flex h-[300px] w-full items-center justify-center rounded-2xl bg-[#1C2C3A] text-[#7F96A3]" fallback="Clinic photo" />
      </section>
      <section id="services" className="bg-[#13232F]">
        <div className="mx-auto grid max-w-[1200px] gap-6 px-6 py-14 [grid-template-columns:repeat(auto-fit,minmax(240px,1fr))]">
          {c.services.map((s) => (
            <div key={s.id} className="flex flex-col gap-2 border-l-2 pl-4" style={{ borderColor: a }}>
              <strong className="text-[17px]">{s.title}</strong>
              <span className="text-sm leading-relaxed text-[#A9BCC7]">{s.short}</span>
              {s.priceFrom && <span className="text-sm font-semibold" style={{ color: a }}>From ₹{s.priceFrom}</span>}
            </div>
          ))}
        </div>
      </section>
      {c.about && (
        <section className="mx-auto max-w-[1200px] px-6 py-14">
          <h2 className="mb-4 text-3xl font-extrabold tracking-tight">About the clinic</h2>
          <p className="max-w-3xl whitespace-pre-line text-[17px] leading-relaxed text-[#A9BCC7]">{c.about}</p>
        </section>
      )}
      {c.doctors.length > 0 && (
        <section id="team" className="mx-auto max-w-[1200px] px-6 py-14">
          <h2 className="mb-6 text-3xl font-extrabold tracking-tight">Your doctors</h2>
          <DoctorGrid doctors={c.doctors} accent={a} dark />
        </section>
      )}
      <StoriesFaqGallery c={c} accent={a} dark />
      <section id="book" className="mx-auto flex max-w-[1200px] flex-wrap gap-8 px-6 py-14">
        <div id="contact" className="flex min-w-0 flex-[1_1_340px] flex-col gap-3">
          <h2 className="text-3xl font-extrabold tracking-tight">Book a consultation</h2>
          <ContactBlock c={c} accent={a} dark />
        </div>
        <div className="min-w-0 flex-[1_1_480px] rounded-2xl border border-[#1E3442] bg-[#13232F] p-6">
          <BookingForm siteKey={siteKey} mode={c.bookingMode} phone={c.phone} whatsapp={c.whatsapp} clinicName={c.displayName} services={c.services} accent={a} dark preview={preview} />
        </div>
      </section>
      <Footer c={c} dark />
    </div>
  );
}

/* ---------------- Warm ---------------- */
function Warm({ content: c, siteKey, preview }: Props) {
  const a = c.brandColor || "#C8553D";
  return (
    <div className="min-h-screen bg-[#F7EDE4] font-sans text-[#3B2A20]">
      <header className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-6 py-5">
        <div className="flex items-center gap-3">
          <Img src={c.logoUrl} alt={`${c.displayName} logo`} className="flex h-11 w-11 items-center justify-center rounded-full bg-[#EAD7C6] text-sm font-bold" fallback={initials(c.displayName)} />
          <strong className="font-serif text-[22px] font-medium">{c.displayName}</strong>
        </div>
        <a href="#book" className="rounded-full px-5 py-2.5 text-sm font-semibold no-underline" style={{ background: a, color: onAccent(a) }}>Book a visit</a>
      </header>
      <section className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-10 px-6 pb-14 pt-8">
        <div className="flex min-w-0 flex-[1_1_420px] flex-col gap-4">
          <h1 className="font-serif text-4xl font-semibold leading-[1.05] sm:text-[56px]">{c.tagline}</h1>
          {c.about && <p className="line-clamp-3 text-lg leading-relaxed text-[#6B5446]">{c.about}</p>}
          <div className="flex flex-wrap gap-2 text-sm font-semibold">
            {c.services.slice(0, 4).map((s) => <span key={s.id} className="rounded-full bg-white px-3.5 py-2">{s.title}</span>)}
          </div>
        </div>
        <Img src={c.heroImageUrl} alt={`${c.displayName} clinic`} className="flex h-[300px] min-w-0 flex-[1_1_360px] items-center justify-center rounded-[140px_28px_140px_28px] bg-[#EAD7C6] text-[#8A6E5C]" fallback="Clinic photo" />
      </section>
      {c.showDantyaLine && c.phone && (
        <div className="mx-auto max-w-[1200px] px-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-white p-5">
            <div className="flex flex-col gap-1"><strong>Can&apos;t get through? We always pick up.</strong><span className="text-sm text-[#6B5446]">Our AI assistant answers in Kannada, Hindi or English and books your slot.</span></div>
            <a href={`tel:${c.phone}`} className="rounded-full bg-[#3B2A20] px-5 py-3 text-sm font-semibold text-[#F7EDE4] no-underline">Call {c.phone}</a>
          </div>
        </div>
      )}
      <section id="services" className="mx-auto flex max-w-[1200px] flex-col gap-6 px-6 py-14">
        <h2 className="font-serif text-4xl font-semibold">What we do</h2>
        <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(240px,1fr))]">
          {c.services.map((s) => (
            <div key={s.id} className="flex flex-col gap-2 rounded-3xl bg-white p-5">
              <strong className="text-[17px]">{s.title}</strong>
              <span className="text-sm leading-relaxed text-[#6B5446]">{s.short}</span>
              {s.priceFrom && <span className="text-sm font-semibold" style={{ color: a }}>From ₹{s.priceFrom}</span>}
            </div>
          ))}
        </div>
      </section>
      {c.about && (
        <section className="mx-auto max-w-[1200px] px-6 pb-14">
          <h2 className="mb-4 font-serif text-3xl font-semibold">About us</h2>
          <p className="max-w-3xl whitespace-pre-line text-[17px] leading-relaxed text-[#6B5446]">{c.about}</p>
        </section>
      )}
      {c.doctors.length > 0 && (
        <section id="team" className="mx-auto max-w-[1200px] px-6 pb-14">
          <h2 className="mb-6 font-serif text-3xl font-semibold">Meet your doctors</h2>
          <DoctorGrid doctors={c.doctors} accent={a} round />
        </section>
      )}
      <StoriesFaqGallery c={c} accent={a} serif />
      <section id="book" className="mx-auto flex max-w-[1200px] flex-wrap gap-8 px-6 py-14">
        <div id="contact" className="flex min-w-0 flex-[1_1_340px] flex-col gap-3">
          <h2 className="font-serif text-4xl font-semibold">Come and see us</h2>
          <ContactBlock c={c} accent={a} />
        </div>
        <div className="min-w-0 flex-[1_1_480px] rounded-3xl bg-white p-6">
          <BookingForm siteKey={siteKey} mode={c.bookingMode} phone={c.phone} whatsapp={c.whatsapp} clinicName={c.displayName} services={c.services} accent={a} preview={preview} />
        </div>
      </section>
      <Footer c={c} />
    </div>
  );
}


/* ---------------- Premium: dark, gold, large photos ---------------- */
function Premium({ content: c, siteKey, preview }: Props) {
  const a = c.brandColor || "#C8A45C";
  const place = [c.area, c.city].filter(Boolean).join(", ");
  return (
    <div className="min-h-screen bg-[#0D0D0F] font-sans text-[#F2EEE6]">
      <section className="relative overflow-hidden">
        {c.heroImageUrl
          ? <img src={c.heroImageUrl} alt={`${c.displayName} clinic`} className="absolute inset-0 h-full w-full object-cover opacity-40" />
          : <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_70%_30%,rgba(200,164,92,0.28),transparent_60%)]" />}
        <div className="absolute inset-0 bg-gradient-to-b from-[#0D0D0F]/40 via-[#0D0D0F]/60 to-[#0D0D0F]" />
        <div className="relative mx-auto flex max-w-[1200px] flex-col gap-24 px-6 pb-28 pt-6">
          <header className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Img src={c.logoUrl} alt={`${c.displayName} logo`} className="flex h-11 w-11 items-center justify-center rounded-full border text-sm font-bold" style={{ borderColor: a, color: a }} fallback={initials(c.displayName)} />
              <span className="text-lg font-semibold tracking-[0.08em]">{c.displayName.toUpperCase()}</span>
            </div>
            <nav className="flex flex-wrap items-center gap-6 text-sm tracking-wide text-[#D8D2C6]">
              <a href="#services" className="text-inherit no-underline">Treatments</a>
              {c.doctors.length > 0 && <a href="#team" className="text-inherit no-underline">Doctors</a>}
              <a href="#contact" className="text-inherit no-underline">Visit</a>
              <a href="#book" className="rounded-full border px-5 py-2.5 no-underline" style={{ borderColor: a, color: a }}>Book a consultation</a>
            </nav>
          </header>
          <div className="flex max-w-[760px] flex-col gap-6">
            {place && <span className="text-xs font-semibold uppercase tracking-[0.3em]" style={{ color: a }}>{place}</span>}
            <h1 className="font-serif text-4xl font-semibold leading-[1.08] sm:text-[60px]">{c.tagline}</h1>
            {c.about && <p className="line-clamp-3 max-w-[600px] text-lg leading-relaxed text-[#CFC8BB]">{c.about}</p>}
            <div className="flex flex-wrap gap-3">
              <a href="#book" className="rounded-full px-7 py-4 font-semibold no-underline" style={{ background: a, color: "#15110A" }}>Book a consultation</a>
              {c.phone && <a href={`tel:${c.phone}`} className="rounded-full border border-white/25 px-7 py-4 font-semibold text-[#F2EEE6] no-underline">Call {c.phone}</a>}
            </div>
          </div>
        </div>
      </section>

      <section id="services" className="mx-auto flex max-w-[1200px] flex-col gap-8 px-6 py-20">
        <div className="flex items-center gap-4"><span className="h-px w-12" style={{ background: a }} /><h2 className="font-serif text-3xl font-semibold sm:text-4xl">Treatments</h2></div>
        <div className="grid gap-x-12 md:grid-cols-2">
          {c.services.map((sv) => (
            <div key={sv.id} className="flex items-baseline justify-between gap-6 border-b border-white/10 py-5">
              <div className="flex flex-col gap-1"><h3 className="text-lg font-semibold">{sv.title}</h3><p className="text-sm leading-relaxed text-[#A9A293]">{sv.short}</p></div>
              {sv.priceFrom && <span className="whitespace-nowrap text-sm" style={{ color: a }}>from ₹{sv.priceFrom}</span>}
            </div>
          ))}
        </div>
      </section>

      {c.gallery.length > 0 && (
        <section className="mx-auto grid max-w-[1200px] gap-3 px-6 pb-8 md:grid-cols-3">
          {c.gallery.slice(0, 6).map((g, i) => <img key={i} src={g} alt={`${c.displayName} photo ${i + 1}`} className={`w-full rounded-2xl object-cover ${i === 0 ? "h-[420px] md:col-span-2 md:row-span-2" : "h-[204px]"}`} loading="lazy" />)}
        </section>
      )}

      {c.doctors.length > 0 && (
        <section id="team" className="mx-auto flex max-w-[1200px] flex-col gap-8 px-6 py-20">
          <div className="flex items-center gap-4"><span className="h-px w-12" style={{ background: a }} /><h2 className="font-serif text-3xl font-semibold sm:text-4xl">Your doctors</h2></div>
          <DoctorGrid doctors={c.doctors} accent={a} dark round />
        </section>
      )}

      <StoriesFaqGallery c={{ ...c, gallery: [] }} accent={a} dark serif />

      <section id="book" className="mx-auto flex max-w-[1200px] flex-wrap gap-10 px-6 py-20">
        <div id="contact" className="flex min-w-0 flex-[1_1_320px] flex-col gap-4">
          <h2 className="font-serif text-3xl font-semibold sm:text-4xl">Book a consultation</h2>
          <ContactBlock c={c} accent={a} dark />
        </div>
        <div className="min-w-0 flex-[1_1_480px] rounded-3xl border border-white/10 bg-white/[0.04] p-6">
          <BookingForm siteKey={siteKey} mode={c.bookingMode} phone={c.phone} whatsapp={c.whatsapp} clinicName={c.displayName} services={c.services} accent={a} dark preview={preview} />
        </div>
      </section>
      <Footer c={c} dark />
    </div>
  );
}

/* ---------------- Specialist: the doctor first ---------------- */
function Specialist({ content: c, siteKey, preview }: Props) {
  const a = c.brandColor || "#1F5FCC";
  const lead = c.doctors[0];
  const others = c.doctors.slice(1);
  return (
    <div className="min-h-screen bg-white font-sans text-[#14213D]">
      <header className="border-b border-[#E5EAF2]">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-6 py-4">
          <div className="flex items-center gap-3">
            <Img src={c.logoUrl} alt={`${c.displayName} logo`} className="flex h-10 w-10 items-center justify-center rounded-lg text-sm font-bold" style={{ background: a, color: onAccent(a) }} fallback={initials(c.displayName)} />
            <span className="text-lg font-bold">{c.displayName}</span>
          </div>
          <nav className="flex flex-wrap items-center gap-5 text-[15px] font-medium">
            <a href="#expertise" className="text-[#14213D] no-underline">Expertise</a>
            {c.gallery.length > 0 && <a href="#cases" className="text-[#14213D] no-underline">Cases</a>}
            <a href="#contact" className="text-[#14213D] no-underline">Visit</a>
            <a href="#book" className="rounded-lg px-4 py-2.5 no-underline" style={{ background: a, color: onAccent(a) }}>Book an appointment</a>
          </nav>
        </div>
      </header>

      <section className="bg-[#F4F7FC]">
        <div className="mx-auto grid max-w-[1200px] items-center gap-10 px-6 py-16 md:grid-cols-[0.9fr_1.1fr]">
          {lead ? (
            <div className="flex flex-col gap-4 rounded-3xl bg-white p-6 shadow-[0_20px_50px_-30px_rgba(20,33,61,0.4)]">
              <Img src={lead.photoUrl} alt={lead.name} className="flex h-[300px] w-full items-center justify-center rounded-2xl bg-[#E5EAF2] text-4xl font-bold text-[#5B6B85]" fallback={initials(lead.name)} />
              <div className="flex flex-col gap-1">
                <strong className="text-2xl">{lead.name}</strong>
                <span className="text-[15px] text-[#4A5A73]">{lead.qualifications}</span>
                {lead.regNo && <span className="text-sm text-[#6B7A90]">Reg. no. {lead.regNo}</span>}
              </div>
            </div>
          ) : <div />}
          <div className="flex flex-col gap-5">
            <span className="text-sm font-bold uppercase tracking-[0.14em]" style={{ color: a }}>{[c.area, c.city].filter(Boolean).join(", ")}</span>
            <h1 className="font-serif text-4xl font-bold leading-[1.08] sm:text-[52px]">{c.tagline}</h1>
            {lead?.bio && <p className="text-lg leading-relaxed text-[#4A5A73]">{lead.bio}</p>}
            <div className="flex flex-wrap gap-2">
              {c.services.slice(0, 6).map((sv) => <span key={sv.id} className="rounded-full border px-3 py-1.5 text-sm font-medium" style={{ borderColor: a, color: a }}>{sv.title}</span>)}
            </div>
            <div className="flex flex-wrap gap-3">
              <a href="#book" className="rounded-lg px-6 py-3.5 font-semibold no-underline" style={{ background: a, color: onAccent(a) }}>Book an appointment</a>
              {c.phone && <a href={`tel:${c.phone}`} className="rounded-lg border border-[#C9D3E3] px-6 py-3.5 font-semibold text-[#14213D] no-underline">Call {c.phone}</a>}
            </div>
          </div>
        </div>
      </section>

      <section id="expertise" className="mx-auto flex max-w-[1200px] flex-col gap-6 px-6 py-16">
        <h2 className="font-serif text-3xl font-bold sm:text-4xl">Areas of expertise</h2>
        <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(260px,1fr))]">
          {c.services.map((sv, i) => (
            <div key={sv.id} className="flex flex-col gap-2 rounded-2xl border border-[#E5EAF2] p-5">
              <span className="text-sm font-bold" style={{ color: a }}>{String(i + 1).padStart(2, "0")}</span>
              <h3 className="text-lg font-bold">{sv.title}</h3>
              <p className="text-sm leading-relaxed text-[#4A5A73]">{sv.short}</p>
              {sv.priceFrom && <span className="text-sm font-semibold text-[#14213D]">From ₹{sv.priceFrom}</span>}
            </div>
          ))}
        </div>
      </section>

      {c.about && (
        <section className="bg-[#F4F7FC]"><div className="mx-auto flex max-w-[900px] flex-col gap-4 px-6 py-16"><h2 className="font-serif text-3xl font-bold">About the practice</h2><p className="whitespace-pre-line text-[17px] leading-relaxed text-[#4A5A73]">{c.about}</p></div></section>
      )}

      {c.gallery.length > 0 && (
        <section id="cases" className="mx-auto flex max-w-[1200px] flex-col gap-6 px-6 py-16">
          <h2 className="font-serif text-3xl font-bold sm:text-4xl">Cases and the clinic</h2>
          <p className="text-sm text-[#6B7A90]">Shown with each patient’s written consent. Results vary from person to person.</p>
          <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(240px,1fr))]">
            {c.gallery.map((g, i) => <img key={i} src={g} alt={`${c.displayName} case or clinic photo ${i + 1}`} className="h-56 w-full rounded-2xl object-cover" loading="lazy" />)}
          </div>
        </section>
      )}

      {others.length > 0 && (
        <section className="mx-auto flex max-w-[1200px] flex-col gap-6 px-6 py-12"><h2 className="font-serif text-3xl font-bold">Also at the practice</h2><DoctorGrid doctors={others} accent={a} /></section>
      )}

      <StoriesFaqGallery c={{ ...c, gallery: [] }} accent={a} serif />

      <section id="book" className="bg-[#F4F7FC]">
        <div className="mx-auto flex max-w-[1200px] flex-wrap gap-8 px-6 py-16">
          <div id="contact" className="flex min-w-0 flex-[1_1_320px] flex-col gap-3"><h2 className="font-serif text-3xl font-bold sm:text-4xl">Book an appointment</h2><ContactBlock c={c} accent={a} /></div>
          <div className="min-w-0 flex-[1_1_480px] rounded-3xl bg-white p-6"><BookingForm siteKey={siteKey} mode={c.bookingMode} phone={c.phone} whatsapp={c.whatsapp} clinicName={c.displayName} services={c.services} accent={a} preview={preview} /></div>
        </div>
      </section>
      <Footer c={c} />
    </div>
  );
}

/* ---------------- Multi-branch: several locations ---------------- */
function MultiBranch({ content: c, siteKey, preview }: Props) {
  const a = c.brandColor || "#0E9384";
  const branches = c.branches ?? [];
  return (
    <div className="min-h-screen bg-[#F6FAF9] font-sans text-[#10302C]">
      <header className="bg-white">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-6 py-4">
          <div className="flex items-center gap-3">
            <Img src={c.logoUrl} alt={`${c.displayName} logo`} className="flex h-10 w-10 items-center justify-center rounded-xl text-sm font-bold" style={{ background: a, color: onAccent(a) }} fallback={initials(c.displayName)} />
            <span className="text-lg font-bold">{c.displayName}</span>
          </div>
          <nav className="flex flex-wrap items-center gap-5 text-[15px] font-medium">
            <a href="#branches" className="text-[#10302C] no-underline">Our clinics</a>
            <a href="#services" className="text-[#10302C] no-underline">Treatments</a>
            {c.doctors.length > 0 && <a href="#team" className="text-[#10302C] no-underline">Doctors</a>}
            <a href="#book" className="rounded-full px-4 py-2.5 no-underline" style={{ background: a, color: onAccent(a) }}>Book a visit</a>
          </nav>
        </div>
      </header>

      <section className="text-white" style={{ background: `linear-gradient(135deg, ${a}, #0B2A33)` }}>
        <div className="mx-auto flex max-w-[1200px] flex-col gap-5 px-6 py-16">
          {branches.length > 0 && <span className="text-sm font-semibold uppercase tracking-[0.14em] text-white/80">{branches.length} clinics · {c.city || "your city"}</span>}
          <h1 className="max-w-[820px] font-serif text-4xl font-bold leading-[1.08] sm:text-[54px]">{c.tagline}</h1>
          {c.about && <p className="line-clamp-3 max-w-[680px] text-lg leading-relaxed text-white/85">{c.about}</p>}
          <div className="flex flex-wrap gap-3"><a href="#branches" className="rounded-full bg-white px-6 py-3.5 font-semibold no-underline" style={{ color: a }}>Find your nearest clinic</a><a href="#book" className="rounded-full border border-white/50 px-6 py-3.5 font-semibold text-white no-underline">Book a visit</a></div>
        </div>
      </section>

      <section id="branches" className="mx-auto flex max-w-[1200px] flex-col gap-6 px-6 py-14">
        <h2 className="font-serif text-3xl font-bold sm:text-4xl">Our clinics</h2>
        {branches.length === 0 && <p className="text-[#4D6662]">Add your branches in Studio, under Clinic details.</p>}
        <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(280px,1fr))]">
          {branches.map((b) => (
            <div key={b.id} className="flex flex-col gap-2 rounded-2xl border border-[#DCE9E6] bg-white p-5">
              <h3 className="text-xl font-bold">{b.name}</h3>
              {b.address && <span className="text-[15px] text-[#4D6662]">{b.address}</span>}
              {b.hours && <span className="text-sm text-[#4D6662]">{b.hours}</span>}
              <div className="mt-2 flex flex-wrap gap-3 text-sm font-semibold">
                {b.phone && <a href={`tel:${b.phone}`} style={{ color: a }}>Call {b.phone}</a>}
                {b.mapsLink && <a href={b.mapsLink} target="_blank" rel="noopener noreferrer" style={{ color: a }}>Directions</a>}
                <a href="#book" style={{ color: a }}>Book here</a>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section id="services" className="bg-white"><div className="mx-auto flex max-w-[1200px] flex-col gap-6 px-6 py-14">
        <h2 className="font-serif text-3xl font-bold sm:text-4xl">Treatments at every clinic</h2>
        <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(240px,1fr))]">
          {c.services.map((sv) => (
            <div key={sv.id} className="flex flex-col gap-2 rounded-2xl bg-[#F6FAF9] p-5"><h3 className="text-[18px] font-bold">{sv.title}</h3><p className="text-sm leading-relaxed text-[#4D6662]">{sv.short}</p>{sv.priceFrom && <span className="text-sm font-semibold" style={{ color: a }}>From ₹{sv.priceFrom}</span>}</div>
          ))}
        </div>
      </div></section>

      {c.doctors.length > 0 && (
        <section id="team" className="mx-auto flex max-w-[1200px] flex-col gap-6 px-6 py-14"><h2 className="font-serif text-3xl font-bold sm:text-4xl">Our doctors</h2><DoctorGrid doctors={c.doctors} accent={a} /></section>
      )}

      <StoriesFaqGallery c={c} accent={a} serif />

      <section id="book" className="mx-auto flex max-w-[1200px] flex-wrap gap-8 px-6 py-14">
        <div id="contact" className="flex min-w-0 flex-[1_1_320px] flex-col gap-3"><h2 className="font-serif text-3xl font-bold sm:text-4xl">Book a visit</h2><p className="text-[15px] text-[#4D6662]">Pick the clinic nearest to you. The team there will confirm your time.</p></div>
        <div className="min-w-0 flex-[1_1_480px] rounded-3xl bg-white p-6"><BookingForm siteKey={siteKey} mode={c.bookingMode} phone={c.phone} whatsapp={c.whatsapp} clinicName={c.displayName} services={c.services} accent={a} preview={preview} branches={branches.map((b) => b.name)} /></div>
      </section>
      <Footer c={c} />
    </div>
  );
}

/* ---------------- shared pieces ---------------- */
function DoctorGrid({ doctors, accent, dark, round }: { doctors: Doctor[]; accent: string; dark?: boolean; round?: boolean }) {
  return (
    <div className="grid gap-5 [grid-template-columns:repeat(auto-fit,minmax(320px,1fr))]">
      {doctors.map((d) => (
        <div key={d.id} className={`flex gap-4 rounded-2xl p-4 ${dark ? "border border-[#1E3442]" : "border border-[#E6E2DA] bg-white"}`}>
          <Img src={d.photoUrl} alt={d.name} className={`flex h-24 w-24 flex-none items-center justify-center text-lg font-bold ${round ? "rounded-full" : "rounded-xl"} ${dark ? "bg-[#1C2C3A]" : "bg-[#E7ECEF]"}`} fallback={initials(d.name)} />
          <div className="flex min-w-0 flex-col gap-1">
            <span className="text-xs font-bold tracking-[0.06em]" style={{ color: accent }}>{d.role === "consultant" ? "CONSULTANT" : "SPECIALIST"}</span>
            <strong className="text-lg">{d.name}</strong>
            <span className={`text-sm ${dark ? "text-[#A9BCC7]" : "text-[#4B575E]"}`}>{[d.qualifications, d.regNo && `Reg. no. ${d.regNo}`].filter(Boolean).join(" · ")}</span>
            {d.bio && <p className={`mt-1 text-sm leading-relaxed ${dark ? "text-[#A9BCC7]" : "text-[#4B575E]"}`}>{d.bio}</p>}
            {d.videoUrl && <a href={d.videoUrl} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold" style={{ color: accent }}>Watch video</a>}
          </div>
        </div>
      ))}
    </div>
  );
}

function StoriesFaqGallery({ c, accent, dark, serif }: { c: SiteContent; accent: string; dark?: boolean; serif?: boolean }) {
  const stories = c.stories.filter((s) => s.consent && s.text);
  const h2 = `${serif ? "font-serif font-semibold" : "font-extrabold tracking-tight"} text-3xl`;
  const muted = dark ? "text-[#A9BCC7]" : "text-[#4B575E]";
  return (
    <>
      {c.gallery.length > 0 && (
        <section className="mx-auto max-w-[1200px] px-6 py-10">
          <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(220px,1fr))]">
            {c.gallery.map((g, i) => <img key={i} src={g} alt={`${c.displayName} photo ${i + 1}`} className="h-52 w-full rounded-2xl object-cover" loading="lazy" />)}
          </div>
        </section>
      )}
      {stories.length > 0 && (
        <section className="mx-auto max-w-[1200px] px-6 py-10">
          <h2 className={`${h2} mb-6`}>What patients say</h2>
          <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(280px,1fr))]">
            {stories.map((s) => (
              <figure key={s.id} className={`m-0 rounded-2xl p-5 ${dark ? "bg-[#13232F]" : "bg-white"}`}>
                <blockquote className={`m-0 text-[15px] leading-relaxed ${muted}`}>{s.text}</blockquote>
                <figcaption className="mt-3 text-sm font-semibold" style={{ color: accent }}>{s.firstName}</figcaption>
              </figure>
            ))}
          </div>
        </section>
      )}
      {c.faqs.length > 0 && (
        <section className="mx-auto max-w-[900px] px-6 py-10">
          <h2 className={`${h2} mb-4`}>Questions</h2>
          {c.faqs.map((f) => (
            <details key={f.id} className={`border-b py-4 ${dark ? "border-[#1E3442]" : "border-[#E6E2DA]"}`}>
              <summary className="cursor-pointer list-none font-semibold">{f.q}</summary>
              <p className={`pt-2 text-[15px] leading-relaxed ${muted}`}>{f.a}</p>
            </details>
          ))}
        </section>
      )}
    </>
  );
}

function ContactBlock({ c, accent, dark }: { c: SiteContent; accent: string; dark?: boolean }) {
  const muted = dark ? "text-[#A9BCC7]" : "text-[#4B575E]";
  return (
    <div className={`flex flex-col gap-2 text-[15px] ${muted}`}>
      {c.address && <span>{c.address}{c.area ? `, ${c.area}` : ""}{c.city ? `, ${c.city}` : ""}</span>}
      {c.mapsLink && <a href={c.mapsLink} target="_blank" rel="noopener noreferrer" className="font-semibold" style={{ color: accent }}>Open in Google Maps</a>}
      <span>{c.hours}</span>
      {c.sundayRule && <span>{c.sundayRule}</span>}
      {c.phone && <a href={`tel:${c.phone}`} className="font-semibold" style={{ color: accent }}>Call {c.phone}{c.showDantyaLine ? " · answered 24/7" : ""}</a>}
      {c.whatsapp && <a href={`https://wa.me/${c.whatsapp.replace(/\D/g, "").replace(/^(\d{10})$/, "91$1")}`} target="_blank" rel="noopener noreferrer" className="font-semibold" style={{ color: accent }}>WhatsApp us</a>}
      {c.email && <a href={`mailto:${c.email}`} className={muted}>{c.email}</a>}
    </div>
  );
}

function Footer({ c, dark }: { c: SiteContent; dark?: boolean }) {
  return (
    <footer className={`border-t ${dark ? "border-[#1E3442] text-[#7F96A3]" : "border-[#E6E2DA] text-[#5B6870]"}`}>
      <div className="mx-auto flex max-w-[1200px] flex-wrap justify-between gap-2 px-6 py-6 text-[13px]">
        <span>© {new Date().getFullYear()} {c.displayName}</span>
        <span className="flex flex-wrap gap-4">
          <a href={PRIVACY_URL} className="text-inherit">Privacy</a>
          <a href={TERMS_URL} className="text-inherit">Terms</a>
          <a href="https://radana.in" className="text-inherit no-underline">Website and booking by Radana</a>
        </span>
      </div>
    </footer>
  );
}

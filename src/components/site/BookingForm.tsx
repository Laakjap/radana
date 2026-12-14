"use client";
import { useState } from "react";
import type { BookingMode, Service } from "@/lib/types";
import { onAccent } from "@/lib/color";
import { PRIVACY_URL } from "@/lib/legal";

const waNumber = (n: string) => {
  const d = n.replace(/\D/g, "");
  return d.length === 10 ? `91${d}` : d;
};

export default function BookingForm({
  siteKey,
  mode,
  phone,
  whatsapp,
  clinicName,
  services,
  accent,
  dark = false,
  preview = false,
  branches = [],
}: {
  siteKey: string;
  mode: BookingMode;
  phone: string;
  whatsapp: string;
  clinicName: string;
  services: Service[];
  accent: string;
  dark?: boolean;
  preview?: boolean;
  /** Multi-branch sites: the patient picks a branch; it is sent at the start of "need". */
  branches?: string[];
}) {
  const [need, setNeed] = useState(services[0]?.title || "Check-up");
  const [branch, setBranch] = useState(branches[0] || "");
  const fullNeed = (branch ? `${branch}: ${need}` : need).slice(0, 120);
  const [day, setDay] = useState("");
  const [part, setPart] = useState("Any time");
  const [name, setName] = useState("");
  const [mobile, setMobile] = useState("");
  const [consent, setConsent] = useState(false);
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [err, setErr] = useState("");

  const fieldCls = `w-full rounded-xl border px-3 py-3 text-[15px] outline-none ${dark ? "border-white/15 bg-white/5 text-white placeholder:text-white/40" : "border-[#C9D0D4] bg-white text-[#1B2328]"}`;
  const labelCls = `flex flex-col gap-1.5 text-sm font-semibold ${dark ? "text-white/80" : ""}`;

  if (mode === "call") {
    return (
      <a href={`tel:${phone}`} className="block rounded-full px-6 py-4 text-center text-base font-semibold no-underline" style={{ background: accent, color: onAccent(accent) }}>
        Call {phone || "the clinic"}
      </a>
    );
  }

  // Local dates (India time on a phone in India), today to 60 days ahead.
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const today = new Date();
  const minDay = iso(today);
  const maxDay = iso(new Date(today.getFullYear(), today.getMonth(), today.getDate() + 60));
  const dayLabel = day ? new Date(`${day}T12:00:00`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" }) : "";
  const when = day ? `${dayLabel} · ${part}` : part === "Any time" ? "" : part;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (preview) {
      setState("done");
      return;
    }
    if (!/^[6-9]\d{9}$/.test(mobile.replace(/\D/g, "").slice(-10))) {
      setErr("Please enter a valid 10-digit mobile number.");
      return;
    }
    if (!consent) {
      setErr("Please tick the box so the clinic may contact you.");
      return;
    }
    setErr("");
    setState("sending");
    const res = await fetch(`/api/sites/${encodeURIComponent(siteKey)}/booking`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, phone: mobile, need: fullNeed, preferredTime: when, consent }),
    });
    if (!res.ok) {
      setState("error");
      setErr(res.status === 429 ? "Too many requests right now. Please call the clinic instead." : "Could not send. Please call the clinic instead.");
      return;
    }
    setState("done");
    if (mode === "whatsapp" && whatsapp) {
      const text = `Hello ${clinicName}, I'd like to book: ${fullNeed}. Preferred time: ${when || "any"}. Name: ${name}.`;
      window.open(`https://wa.me/${waNumber(whatsapp)}?text=${encodeURIComponent(text)}`, "_blank", "noopener");
    }
  }

  if (state === "done") {
    return (
      <div className={`rounded-2xl p-5 text-[15px] ${dark ? "bg-white/10 text-white" : "bg-[#EEF5EF] text-[#1E4D2B]"}`}>
        <strong>Request sent.</strong> The clinic will call you on {mobile || "your number"} to confirm the time.
        {mode === "whatsapp" && " A WhatsApp message with your request has also opened."}
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      {branches.length > 0 && (
        <label className={labelCls}>
          Which clinic?
          <select value={branch} onChange={(e) => setBranch(e.target.value)} className={fieldCls}>
            {branches.map((b) => <option key={b}>{b}</option>)}
          </select>
        </label>
      )}
      <label className={labelCls}>
        What do you need?
        <select value={need} onChange={(e) => setNeed(e.target.value)} className={fieldCls}>
          {services.map((s) => <option key={s.id}>{s.title}</option>)}
          <option>Something else</option>
        </select>
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className={labelCls}>
          Preferred date
          <input type="date" value={day} min={minDay} max={maxDay} onChange={(e) => setDay(e.target.value)} className={fieldCls} style={dark ? { colorScheme: "dark" } : undefined} />
        </label>
        <label className={labelCls}>
          Preferred time
          <select value={part} onChange={(e) => setPart(e.target.value)} className={fieldCls}>
            <option>Any time</option>
            <option>Morning (9–12)</option>
            <option>Afternoon (12–4)</option>
            <option>Evening (4–8)</option>
          </select>
        </label>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className={labelCls}>
          Name
          <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" className={fieldCls} />
        </label>
        <label className={labelCls}>
          Mobile
          <input required value={mobile} onChange={(e) => setMobile(e.target.value)} inputMode="tel" placeholder="10-digit mobile" className={fieldCls} />
        </label>
      </div>
      <label className={`flex items-start gap-2 text-sm ${dark ? "text-white/80" : "text-[#1B2328]"}`}>
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1" />
        <span>
          I agree that {clinicName || "the clinic"} may contact me on this number about my visit.{" "}
          <a href={PRIVACY_URL} target="_blank" rel="noopener" className="underline">How my details are used</a>
        </span>
      </label>
      {err && <p className="text-sm text-[#B4372A]">{err}</p>}
      <button disabled={state === "sending"} className="rounded-full px-6 py-3.5 text-base font-semibold disabled:opacity-60" style={{ background: accent, color: onAccent(accent) }}>
        {state === "sending" ? "Sending…" : mode === "whatsapp" ? "Send request on WhatsApp" : "Request this time"}
      </button>
      <p className={`text-xs ${dark ? "text-white/50" : "text-[#5B6870]"}`}>We only use your number to confirm your visit. Requests are deleted after 12 months.</p>
    </form>
  );
}

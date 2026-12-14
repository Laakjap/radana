"use client";
import type { TemplateId } from "@/lib/types";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { nextPrompt, extractFromReply, FIELD_ORDER, FIELD_LABELS, type ClinicFields } from "@/lib/onboarding-ai";
import { MiniHeader } from "@/components/marketing/Brand";
import { TEMPLATES } from "@/lib/site-defaults";
import type { OnboardingView } from "@/lib/public";

type Msg = { role: "bot" | "user"; text: string };

export default function Onboard({ params }: { params: { key: string } }) {
  const router = useRouter();
  const [mode, setMode] = useState<"chat" | "form">("chat");
  const [fields, setFields] = useState<ClinicFields>({});
  const [plan, setPlan] = useState<string>("clinic");
  const [template, setTemplate] = useState<TemplateId>("classic");
  const [messages, setMessages] = useState<Msg[]>([]);
  const [pending, setPending] = useState<keyof ClinicFields | null>(null);
  const [input, setInput] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch(`/api/onboarding/${params.key}`)
      .then((r) => r.json())
      .then((v: OnboardingView & { error?: string }) => {
        if (v.error) return setError("This onboarding link isn't valid.");
        if (v.status === "pending_review" || v.status === "approved") return router.replace(`/onboard/${params.key}/preview`);
        const f: ClinicFields = {};
        for (const k of FIELD_ORDER) if (v[k]) f[k] = v[k];
        setFields(f);
        setPlan(v.plan);
        setTemplate(v.template);
        setNote(v.reviewNote);
        const { field, prompt } = nextPrompt(f);
        setPending(field);
        if (v.reviewNote) setMode("form");
        setMessages([{ role: "bot", text: `Hi, I'm Radana's setup assistant. ${field ? prompt : "Everything's filled in. Pick a website look and see your preview."}` }]);
      });
  }, [params.key, router]);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight, behavior: "smooth" });
  }, [messages]);

  function sendChat() {
    if (!input.trim() || !pending) return;
    const raw = input.trim();
    setMessages((m) => [...m, { role: "user", text: raw }]);
    setInput("");
    let value = extractFromReply(pending, raw);
    if (value === "__SAME__") value = fields.registeredName || "";
    const updated = { ...fields, [pending]: value };
    setFields(updated);
    const { field, prompt } = nextPrompt(updated);
    setPending(field);
    setTimeout(() => setMessages((m) => [...m, { role: "bot", text: prompt }]), 300);
  }

  const required: (keyof ClinicFields)[] = ["registeredName", "brandName", "contactNumber", "email", "location"];
  const filled = FIELD_ORDER.filter((f) => fields[f]).length;
  const ready = required.every((f) => fields[f]);

  async function goToPreview() {
    setSaving(true);
    setError("");
    const res = await fetch(`/api/onboarding/${params.key}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...fields, plan, template }),
    });
    setSaving(false);
    if (!res.ok) return setError((await res.json()).error || "Could not save");
    router.push(`/onboard/${params.key}/preview`);
  }

  if (error && !messages.length) return <main className="p-10 text-center">{error}</main>;

  return (
    <main className="flex min-h-screen flex-col bg-paper">
      <MiniHeader
        right={
          <>
            <span className="hidden text-xs sm:inline">{filled}/{FIELD_ORDER.length} details</span>
            <div className="flex rounded-lg bg-ink-soft p-1" role="group" aria-label="Input mode">
              {(["chat", "form"] as const).map((m) => (
                <button key={m} onClick={() => setMode(m)} aria-pressed={mode === m} className={`rounded-md px-3 py-1.5 text-xs font-semibold ${mode === m ? "bg-gold-light text-ink-deep" : "text-mist"}`}>
                  {m === "chat" ? "Chat" : "Form"}
                </button>
              ))}
            </div>
          </>
        }
      />
      <div className="h-1 w-full bg-line"><div className="h-1 bg-navy transition-all" style={{ width: `${(filled / FIELD_ORDER.length) * 100}%` }} /></div>

      <div className="mx-auto grid w-full max-w-6xl flex-1 gap-8 px-6 py-8 lg:grid-cols-[1fr_360px]">
        <section className="flex min-h-[460px] flex-col">
          {note && <div className="mb-4 rounded-xl bg-gold-tint p-4 text-sm text-gold-text"><strong>Changes requested:</strong> {note}</div>}
          {mode === "chat" ? (
            <>
              <div ref={logRef} className="mb-4 flex-1 space-y-3 overflow-y-auto">
                {messages.map((m, i) => (
                  <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                    <div className={`max-w-[80%] px-4 py-2.5 text-[15px] leading-relaxed ${m.role === "user" ? "rounded-2xl rounded-br-md bg-navy text-white" : "rounded-2xl rounded-bl-md border border-line bg-white"}`}>{m.text}</div>
                  </div>
                ))}
              </div>
              {pending && (
                <div className="flex gap-2">
                  <label className="sr-only" htmlFor="chat-in">Your answer</label>
                  <input id="chat-in" value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => e.key === "Enter" && sendChat()} placeholder="Type your answer…" className="field flex-1 rounded-full px-4 py-3" />
                  <button onClick={sendChat} aria-label="Send" className="h-12 w-12 rounded-full bg-navy text-lg font-bold text-white">↑</button>
                </div>
              )}
            </>
          ) : (
            <div className="space-y-4">
              {FIELD_ORDER.map((f) => (
                <div key={f}>
                  <label className="label" htmlFor={f}>{FIELD_LABELS[f]}{f === "mapsLink" ? " (optional)" : ""}</label>
                  <input id={f} value={fields[f] || ""} onChange={(e) => setFields({ ...fields, [f]: e.target.value })} className="field" />
                </div>
              ))}
            </div>
          )}
        </section>

        <aside className="flex flex-col gap-5">
          <div className="card p-5">
            <h2 className="mb-3 font-serif text-lg">Plan</h2>
            <div className="grid grid-cols-1 gap-2">
              {([["website", "Basic", "₹2,999/mo · website and bookings"], ["clinic", "Pro", "₹5,999/mo · website + clinic software, 3 chairs"], ["clinic_pro", "Advanced", "₹9,999/mo · Pro + AI notes and AI receptionist"]] as const).map(([v, n, p]) => (
                <button key={v} onClick={() => setPlan(v)} aria-pressed={plan === v} className={`rounded-xl border p-3 text-left ${plan === v ? "border-navy bg-navy-tint" : "border-line bg-white"}`}>
                  <div className="font-semibold">{n}</div><div className="text-xs text-muted">{p}</div>
                </button>
              ))}
            </div>
            <p className="mt-2 text-xs text-muted">Prices before GST. You can change plan later.</p>
          </div>
          <div className="card p-5">
            <h2 className="mb-3 font-serif text-lg">Website look</h2>
            <div className="flex flex-col gap-2">
              {TEMPLATES.map((t) => (
                <button key={t.id} onClick={() => setTemplate(t.id)} aria-pressed={template === t.id} className={`flex items-center gap-3 rounded-xl border p-3 text-left ${template === t.id ? "border-navy bg-navy-tint" : "border-line bg-white"}`}>
                  <span className="h-8 w-8 flex-none rounded-lg" style={{ background: t.defaultColor }} />
                  <span><span className="block font-semibold">{t.name}</span><span className="block text-xs text-muted">{t.blurb}</span></span>
                </button>
              ))}
            </div>
          </div>
          {error && <p className="text-sm text-danger-text">{error}</p>}
          <button onClick={goToPreview} disabled={!ready || saving} className="btn-primary py-3.5 text-base">
            {saving ? "Saving…" : "See my preview"}
          </button>
          {!ready && <p className="text-xs text-muted">Fill in the clinic name, phone, email and area to continue.</p>}
        </aside>
      </div>
    </main>
  );
}

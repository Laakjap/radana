"use client";
// One website editor, used by the clinic in Studio and by you in Ops.
// Edits the draft; saving never touches the live site. Publishing is a
// separate, Ops-only step.
import { useId, useMemo, useState } from "react";
import type { SiteContent, Doctor, Service, Story, Faq, TemplateId, BookingMode, Branch } from "@/lib/types";
import { TEMPLATES, STARTER_SERVICES, FAQ_BANK, uid } from "@/lib/site-defaults";
import { siteChecks } from "@/lib/checks";

const STEPS = ["Brand", "Clinic details", "Team", "Services", "Photos and video", "Patient stories", "FAQs", "Booking and SEO"] as const;
type Step = (typeof STEPS)[number];

function Field({ label, value, onChange, placeholder, multiline, hint, extra }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; multiline?: boolean; hint?: string; extra?: React.ReactNode }) {
  const id = useId();
  return (
    <div>
      <div className="flex items-end justify-between gap-2"><label htmlFor={id} className="label">{label}</label>{extra}</div>
      {multiline ? (
        <textarea id={id} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} className="field min-h-[90px]" />
      ) : (
        <input id={id} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} className="field" />
      )}
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}


const MAX_BYTES = 4 * 1024 * 1024;
const OK_TYPES = ["image/jpeg", "image/png", "image/webp"];

// Phone photos are often 5-10 MB or HEIC. Shrink anything too big (or in another
// format the browser can open) to a JPEG of at most 2000 px on the long side.
async function prepareImage(file: File): Promise<Blob> {
  if (OK_TYPES.includes(file.type) && file.size <= MAX_BYTES) return file;
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(file);
  } catch {
    throw new Error("This browser can't open that file. Use a JPG, PNG or WebP photo.");
  }
  const scale = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  for (const q of [0.85, 0.7, 0.55]) {
    const out = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", q));
    if (out && out.size <= MAX_BYTES) return out;
  }
  throw new Error("That photo is too large even after shrinking it. Please use a smaller one.");
}

function useUpload(uploadUrl: string) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function upload(file: File): Promise<string | null> {
    setBusy(true);
    setErr("");
    try {
      const body = new FormData();
      body.append("file", await prepareImage(file), file.name.replace(/\.[^.]+$/, "") + ".jpg");
      const res = await fetch(uploadUrl, { method: "POST", body });
      const j = await res.json().catch(() => null);
      if (!res.ok || !j?.url) throw new Error(j?.error || `Upload failed (error ${res.status}).`);
      return j.url as string;
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Upload failed.");
      return null;
    } finally {
      setBusy(false);
    }
  }
  return { busy, err, upload };
}

function UploadButton({ uploadUrl, onUploaded, label = "Upload photo" }: { uploadUrl: string; onUploaded: (url: string) => void; label?: string }) {
  const { busy, err, upload } = useUpload(uploadUrl);
  const id = useId();
  return (
    <span className="inline-flex flex-col">
      <label htmlFor={id} className={`btn-ghost cursor-pointer whitespace-nowrap ${busy ? "pointer-events-none opacity-60" : ""}`}>{busy ? "Uploading…" : label}</label>
      <input
        id={id}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          const url = await upload(f);
          if (url) onUploaded(url);
        }}
      />
      {err && <span role="alert" className="mt-1 text-xs text-danger-text">{err}</span>}
    </span>
  );
}

function ImageField({ label, value, onChange, uploadUrl, hint }: { label: string; value: string; onChange: (v: string) => void; uploadUrl: string; hint?: string }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      <div className="flex items-start gap-3">
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={value} alt="" className="h-14 w-14 shrink-0 rounded-lg border border-line object-cover" />
        ) : (
          <div aria-hidden="true" className="h-14 w-14 shrink-0 rounded-lg border border-dashed border-line" />
        )}
        <input id={id} value={value} placeholder="Upload, or paste an https link" onChange={(e) => onChange(e.target.value)} className="field" />
        <UploadButton uploadUrl={uploadUrl} onUploaded={onChange} />
      </div>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}

function AiButton({ aiUrl, field, itemId, draft, current, onText }: { aiUrl: string; field: string; itemId?: string; draft: SiteContent; current: string; onText: (t: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function go() {
    setBusy(true);
    setErr("");
    try {
      const res = await fetch(aiUrl, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ field, itemId, draft }) });
      const j = await res.json().catch(() => null);
      if (!res.ok || !j?.text) throw new Error(j?.error || `Couldn't write that (error ${res.status}).`);
      onText(j.text);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't write that.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <span className="mb-1 inline-flex flex-col items-end">
      <button type="button" onClick={go} disabled={busy} className="rounded-lg border border-line bg-white px-2.5 py-1 text-xs font-semibold text-navy hover:border-muted disabled:opacity-50">
        {busy ? "Writing…" : current.trim() ? "Improve with AI" : "Write with AI"}
      </button>
      {err && <span role="alert" className="mt-1 text-xs text-danger-text">{err}</span>}
    </span>
  );
}

export default function SiteEditor({
  initial,
  saveUrl,
  uploadUrl,
  aiUrl,
  previewUrl,
  audience,
  onSaved,
}: {
  initial: SiteContent;
  saveUrl: string;
  uploadUrl: string;
  aiUrl: string;
  previewUrl: string | null;
  audience: "clinic" | "ops";
  onSaved?: (c: SiteContent) => void;
}) {
  const [c, setC] = useState<SiteContent>(initial);
  const [step, setStep] = useState<Step>("Brand");
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const checks = useMemo(() => siteChecks(c), [c]);
  const issues = checks.filter((x) => !x.ok);

  const set = <K extends keyof SiteContent>(k: K, v: SiteContent[K]) => {
    setC((p) => ({ ...p, [k]: v }));
    setDirty(true);
  };
  const upd = <T extends { id: string }>(k: "doctors" | "services" | "stories" | "faqs", id: string, patch: Partial<T>) =>
    set(k, (c[k] as unknown as T[]).map((x) => (x.id === id ? { ...x, ...patch } : x)) as never);
  const del = (k: "doctors" | "services" | "stories" | "faqs", id: string) => set(k, (c[k] as { id: string }[]).filter((x) => x.id !== id) as never);
  const move = (k: "doctors" | "services" | "stories" | "faqs", id: string, dir: -1 | 1) => {
    const arr = [...(c[k] as { id: string }[])];
    const i = arr.findIndex((x) => x.id === id);
    const j = i + dir;
    if (j < 0 || j >= arr.length) return;
    [arr[i], arr[j]] = [arr[j], arr[i]];
    set(k, arr as never);
  };

  async function save() {
    setSaving(true);
    setMsg("");
    const res = await fetch(saveUrl, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(c) });
    setSaving(false);
    if (!res.ok) return setMsg((await res.json().catch(() => ({}))).error || "Could not save");
    const saved = (await res.json()).draft as SiteContent;
    setC(saved);
    setDirty(false);
    setMsg("Saved");
    onSaved?.(saved);
  }

  const smallBtn = "rounded-lg border border-line bg-white px-2.5 py-1.5 text-xs font-semibold hover:border-muted";

  return (
    <div className="flex flex-col gap-5 lg:flex-row">
      <nav aria-label="Website sections" className="card flex h-fit flex-col gap-0.5 p-2 lg:w-56 lg:flex-none">
        {STEPS.map((s, i) => (
          <button key={s} onClick={() => setStep(s)} aria-current={step === s} className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm ${step === s ? "bg-paper font-bold" : "font-medium hover:bg-paper-soft"}`}>
            <span className={`flex h-6 w-6 flex-none items-center justify-center rounded-full text-xs font-bold ${step === s ? "bg-ink text-white" : "bg-line-soft text-body"}`}>{i + 1}</span>
            {s}
          </button>
        ))}
        <div className="mt-2 border-t border-line-soft p-3 text-xs text-muted">
          {issues.length === 0 ? <span className="font-semibold text-navy-deep">All checks pass</span> : <span>{issues.length} thing(s) to fix before publishing. See Booking and SEO.</span>}
        </div>
      </nav>

      <section className="card min-w-0 flex-1 p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-serif text-2xl">{step}</h2>
          <div className="flex items-center gap-2">
            {msg && <span className={`text-sm ${msg === "Saved" ? "text-navy-deep" : "text-danger-text"}`}>{msg}</span>}
            {previewUrl && <a href={previewUrl} target="_blank" rel="noopener" className="btn-ghost">Open preview</a>}
            <button onClick={save} disabled={saving || !dirty} className="btn-primary">{saving ? "Saving…" : dirty ? "Save draft" : "Saved"}</button>
          </div>
        </div>

        {step === "Brand" && (
          <div className="flex flex-col gap-4">
            <div>
              <span className="label">Template</span>
              <div className="grid gap-2 sm:grid-cols-3">
                {TEMPLATES.map((t) => (
                  <button key={t.id} onClick={() => { set("template", t.id as TemplateId); set("brandColor", t.defaultColor); }} aria-pressed={c.template === t.id} className={`rounded-xl border p-3 text-left ${c.template === t.id ? "border-navy bg-navy-tint" : "border-line"}`}>
                    <span className="mb-2 block h-6 w-10 rounded" style={{ background: t.defaultColor }} />
                    <span className="block font-semibold">{t.name}</span>
                    <span className="block text-xs text-muted">{t.blurb}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Clinic name on the website" value={c.displayName} onChange={(v) => set("displayName", v)} />
              <div>
                <label className="label" htmlFor="brandColor">Main colour</label>
                <div className="flex items-center gap-2">
                  <input id="brandColor" type="color" value={c.brandColor} onChange={(e) => set("brandColor", e.target.value)} className="h-11 w-14 cursor-pointer rounded-lg border border-line" />
                  <input aria-label="Colour hex" value={c.brandColor} onChange={(e) => set("brandColor", e.target.value)} className="field" />
                </div>
              </div>
            </div>
            <Field label="Headline" value={c.tagline} onChange={(v) => set("tagline", v)} hint="One sentence. Avoid claims like 'best' or 'painless'." extra={<AiButton aiUrl={aiUrl} field="tagline" draft={c} current={c.tagline} onText={(t) => set("tagline", t)} />} />
            <Field label="About the clinic" value={c.about} onChange={(v) => set("about", v)} multiline hint="Write a few facts in your own words (years, focus, what patients like), then press Improve with AI." extra={<AiButton aiUrl={aiUrl} field="about" draft={c} current={c.about} onText={(t) => set("about", t)} />} />
            <ImageField label="Logo" value={c.logoUrl} onChange={(v) => set("logoUrl", v)} uploadUrl={uploadUrl} hint="PNG with a clear background works best." />
          </div>
        )}

        {step === "Clinic details" && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Street address" value={c.address} onChange={(v) => set("address", v)} />
            <Field label="Area" value={c.area} onChange={(v) => set("area", v)} />
            <Field label="City" value={c.city} onChange={(v) => set("city", v)} />
            <Field label="Google Maps link" value={c.mapsLink} onChange={(v) => set("mapsLink", v)} />
            <Field label="Phone" value={c.phone} onChange={(v) => set("phone", v)} />
            <Field label="WhatsApp number" value={c.whatsapp} onChange={(v) => set("whatsapp", v)} />
            <Field label="Email" value={c.email} onChange={(v) => set("email", v)} />
            <Field label="Hours" value={c.hours} onChange={(v) => set("hours", v)} hint="Include the lunch break." />
            <Field label="Sunday" value={c.sundayRule} onChange={(v) => set("sundayRule", v)} />
            {c.template === "multibranch" && (
              <div className="flex flex-col gap-3 sm:col-span-2">
                <strong className="text-sm">Branches</strong>
                <p className="text-xs text-muted">Each branch shows on the website with its address, timings and phone. Patients pick a branch when they book.</p>
                {(c.branches ?? []).map((b) => {
                  const patch = (p: Partial<Branch>) => set("branches", (c.branches ?? []).map((x) => (x.id === b.id ? { ...x, ...p } : x)));
                  return (
                    <div key={b.id} className="grid gap-3 rounded-xl border border-line p-4 sm:grid-cols-2">
                      <Field label="Branch name (area)" value={b.name} onChange={(v) => patch({ name: v })} />
                      <Field label="Phone" value={b.phone} onChange={(v) => patch({ phone: v })} />
                      <Field label="Address" value={b.address} onChange={(v) => patch({ address: v })} />
                      <Field label="Hours" value={b.hours} onChange={(v) => patch({ hours: v })} />
                      <Field label="Google Maps link" value={b.mapsLink} onChange={(v) => patch({ mapsLink: v })} />
                      <div className="flex items-end"><button className={smallBtn} onClick={() => set("branches", (c.branches ?? []).filter((x) => x.id !== b.id))}>Remove branch</button></div>
                    </div>
                  );
                })}
                <button className={`${smallBtn} self-start`} onClick={() => set("branches", [...(c.branches ?? []), { id: uid(), name: "", address: "", mapsLink: "", phone: "", hours: "" }])}>+ Add a branch</button>
              </div>
            )}
          </div>
        )}

        {step === "Team" && (
          <div className="flex flex-col gap-4">
            {c.doctors.length === 0 && <p className="text-sm text-muted">No doctors yet. Add at least one.</p>}
            {c.doctors.map((d, i) => (
              <div key={d.id} className="rounded-2xl border border-line p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <strong>Doctor {i + 1}</strong>
                  <div className="flex gap-1.5">
                    <button className={smallBtn} onClick={() => move("doctors", d.id, -1)} aria-label="Move up">↑</button>
                    <button className={smallBtn} onClick={() => move("doctors", d.id, 1)} aria-label="Move down">↓</button>
                    <button className={smallBtn} onClick={() => del("doctors", d.id)}>Remove</button>
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Name" value={d.name} onChange={(v) => upd<Doctor>("doctors", d.id, { name: v })} placeholder="Dr. …" />
                  <Field label="Qualifications" value={d.qualifications} onChange={(v) => upd<Doctor>("doctors", d.id, { qualifications: v })} placeholder="BDS, MDS (…)" />
                  <Field label="Dental council reg. no." value={d.regNo} onChange={(v) => upd<Doctor>("doctors", d.id, { regNo: v })} />
                  <div>
                    <span className="label">Role</span>
                    <div className="flex gap-2">
                      {(["specialist", "consultant"] as const).map((r) => (
                        <button key={r} onClick={() => upd<Doctor>("doctors", d.id, { role: r })} aria-pressed={d.role === r} className={`rounded-full border px-4 py-2 text-sm font-semibold capitalize ${d.role === r ? "border-navy bg-navy text-white" : "border-line"}`}>{r}</button>
                      ))}
                    </div>
                  </div>
                  <ImageField label="Photo" value={d.photoUrl} onChange={(v) => upd<Doctor>("doctors", d.id, { photoUrl: v })} uploadUrl={uploadUrl} />
                  <Field label="Video link (optional)" value={d.videoUrl} onChange={(v) => upd<Doctor>("doctors", d.id, { videoUrl: v })} placeholder="YouTube or Vimeo" />
                </div>
                <div className="mt-3"><Field label="Short bio" value={d.bio} onChange={(v) => upd<Doctor>("doctors", d.id, { bio: v })} multiline extra={<AiButton aiUrl={aiUrl} field="doctorBio" itemId={d.id} draft={c} current={d.bio} onText={(t) => upd<Doctor>("doctors", d.id, { bio: t })} />} /></div>
              </div>
            ))}
            <button className="btn-ghost self-start" onClick={() => set("doctors", [...c.doctors, { id: uid(), name: "", qualifications: "", regNo: "", bio: "", photoUrl: "", videoUrl: "", role: c.doctors.length ? "consultant" : "specialist" }])}>+ Add doctor</button>
          </div>
        )}

        {step === "Services" && (
          <div className="flex flex-col gap-3">
            {c.services.map((s) => (
              <div key={s.id} className="grid gap-3 rounded-2xl border border-line p-4 sm:grid-cols-[1fr_2fr_120px_auto]">
                <Field label="Service" value={s.title} onChange={(v) => upd<Service>("services", s.id, { title: v })} />
                <Field label="One line about it" value={s.short} onChange={(v) => upd<Service>("services", s.id, { short: v })} extra={s.title ? <AiButton aiUrl={aiUrl} field="serviceShort" itemId={s.id} draft={c} current={s.short} onText={(t) => upd<Service>("services", s.id, { short: t })} /> : undefined} />
                <Field label="From ₹ (optional)" value={s.priceFrom} onChange={(v) => upd<Service>("services", s.id, { priceFrom: v.replace(/[^\d,]/g, "") })} />
                <div className="flex items-end gap-1.5">
                  <button className={smallBtn} onClick={() => move("services", s.id, -1)} aria-label="Move up">↑</button>
                  <button className={smallBtn} onClick={() => del("services", s.id)}>Remove</button>
                </div>
              </div>
            ))}
            <div className="flex flex-wrap gap-2">
              {STARTER_SERVICES.filter((s) => !c.services.some((x) => x.title === s.title)).map((s) => (
                <button key={s.title} className={smallBtn} onClick={() => set("services", [...c.services, { ...s, id: uid() }])}>+ {s.title}</button>
              ))}
              <button className={smallBtn} onClick={() => set("services", [...c.services, { id: uid(), title: "", short: "", priceFrom: "" }])}>+ Custom service</button>
            </div>
          </div>
        )}

        {step === "Photos and video" && (
          <div className="flex flex-col gap-4">
            <ImageField label="Main photo (top of the page)" value={c.heroImageUrl} onChange={(v) => set("heroImageUrl", v)} uploadUrl={uploadUrl} hint="A bright, wide photo of the clinic or team. Big phone photos are shrunk automatically." />
            <div>
              <span className="label">Gallery photos</span>
              {c.gallery.map((g, i) => (
                <div key={i} className="mb-2 flex items-center gap-2">
                  {g ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={g} alt="" className="h-10 w-10 shrink-0 rounded-md border border-line object-cover" />
                  ) : null}
                  <input aria-label={`Gallery photo ${i + 1}`} value={g} onChange={(e) => set("gallery", c.gallery.map((x, j) => (j === i ? e.target.value : x)))} className="field" />
                  <button className={smallBtn} onClick={() => set("gallery", c.gallery.filter((_, j) => j !== i))}>Remove</button>
                </div>
              ))}
              <div className="flex flex-wrap items-start gap-2">
                <UploadButton uploadUrl={uploadUrl} label="+ Upload gallery photo" onUploaded={(url) => set("gallery", [...c.gallery, url])} />
                <button className={smallBtn} onClick={() => set("gallery", [...c.gallery, ""])}>+ Add photo link</button>
              </div>
            </div>
            <p className="text-xs text-muted">Doctor videos are added on each doctor in Team. Use YouTube or Vimeo links; videos are not hosted on Radana.</p>
          </div>
        )}

        {step === "Patient stories" && (
          <div className="flex flex-col gap-3">
            <p className="text-sm text-body">Only real patients, and only with their permission. Stories without the consent box ticked are never shown.</p>
            {c.stories.map((s) => (
              <div key={s.id} className="rounded-2xl border border-line p-4">
                <div className="grid gap-3 sm:grid-cols-[200px_1fr]">
                  <Field label="Patient first name" value={s.firstName} onChange={(v) => upd<Story>("stories", s.id, { firstName: v })} />
                  <Field label="What they said" value={s.text} onChange={(v) => upd<Story>("stories", s.id, { text: v })} multiline />
                </div>
                <div className="mt-2 flex items-center justify-between">
                  <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={s.consent} onChange={(e) => upd<Story>("stories", s.id, { consent: e.target.checked })} /> Patient agreed to this being shown</label>
                  <button className={smallBtn} onClick={() => del("stories", s.id)}>Remove</button>
                </div>
              </div>
            ))}
            <button className="btn-ghost self-start" onClick={() => set("stories", [...c.stories, { id: uid(), firstName: "", text: "", consent: false }])}>+ Add story</button>
          </div>
        )}

        {step === "FAQs" && (
          <div className="flex flex-col gap-3">
            {c.faqs.map((f) => (
              <div key={f.id} className="rounded-2xl border border-line p-4">
                <Field label="Question" value={f.q} onChange={(v) => upd<Faq>("faqs", f.id, { q: v })} />
                <div className="mt-3"><Field label="Answer" value={f.a} onChange={(v) => upd<Faq>("faqs", f.id, { a: v })} multiline /></div>
                <div className="mt-2 flex justify-end gap-1.5">
                  <button className={smallBtn} onClick={() => move("faqs", f.id, -1)} aria-label="Move up">↑</button>
                  <button className={smallBtn} onClick={() => del("faqs", f.id)}>Remove</button>
                </div>
              </div>
            ))}
            <div className="flex flex-wrap gap-2">
              {FAQ_BANK.filter((f) => !c.faqs.some((x) => x.q === f.q)).map((f) => (
                <button key={f.q} className={smallBtn} onClick={() => set("faqs", [...c.faqs, { ...f, id: uid() }])}>+ {f.q}</button>
              ))}
              <button className={smallBtn} onClick={() => set("faqs", [...c.faqs, { id: uid(), q: "", a: "" }])}>+ Custom question</button>
            </div>
          </div>
        )}

        {step === "Booking and SEO" && (
          <div className="flex flex-col gap-5">
            <div>
              <span className="label">How patients book from the website</span>
              <div className="grid gap-2 sm:grid-cols-3">
                {([["whatsapp", "Request + WhatsApp", "Form sends a request to you and opens WhatsApp."], ["slots", "Request a time", "Form sends a request; your team calls back to confirm."], ["call", "Call only", "A big call button."]] as [BookingMode, string, string][]).map(([v, n, d]) => (
                  <button key={v} onClick={() => set("bookingMode", v)} aria-pressed={c.bookingMode === v} className={`rounded-xl border p-3 text-left ${c.bookingMode === v ? "border-navy bg-navy-tint" : "border-line"}`}>
                    <span className="block font-semibold">{n}</span><span className="block text-xs text-muted">{d}</span>
                  </button>
                ))}
              </div>
              <p className="mt-1 text-xs text-muted">Live calendar slots arrive with the clinic tool (Phase 3).</p>
            </div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={c.aiChat !== false} onChange={(e) => set("aiChat", e.target.checked)} /> &quot;Ask us&quot; AI chat for patients (answers from this website and takes booking requests)</label>
            {audience === "ops" && (<label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={c.showDantyaLine} onChange={(e) => set("showDantyaLine", e.target.checked)} /> Show &quot;Call us, answered 24/7&quot; (only turn on once Dantya is live for this clinic)</label>)}
            <div className="grid gap-4">
              <Field label={`Google title (${c.seo.title.length} characters, aim 30–65)`} value={c.seo.title} onChange={(v) => set("seo", { ...c.seo, title: v })} extra={<AiButton aiUrl={aiUrl} field="seoTitle" draft={c} current={c.seo.title} onText={(t) => set("seo", { ...c.seo, title: t })} />} />
              <Field label={`Google description (${c.seo.description.length} characters, aim 70–160)`} value={c.seo.description} onChange={(v) => set("seo", { ...c.seo, description: v })} multiline extra={<AiButton aiUrl={aiUrl} field="seoDescription" draft={c} current={c.seo.description} onText={(t) => set("seo", { ...c.seo, description: t })} />} />
              {audience === "ops" && <Field label="Target searches (for your notes)" value={c.seo.keywords} onChange={(v) => set("seo", { ...c.seo, keywords: v })} placeholder="dentist indiranagar, root canal indiranagar" />}
            </div>
            <div className="rounded-xl border border-line-soft p-4">
              <span className="text-xs text-muted">How it looks on Google</span>
              <div className="mt-1 text-[18px] leading-snug text-[#1A0DAB]">{c.seo.title || c.displayName}</div>
              <div className="text-sm text-body">{c.seo.description}</div>
            </div>
            <div>
              <h3 className="mb-2 font-serif text-lg">Checks before publishing</h3>
              <ul className="divide-y divide-line-soft text-sm">
                {checks.map((k) => (
                  <li key={k.label} className="flex justify-between gap-3 py-2">
                    <span>{k.label}</span>
                    <span className={`text-right font-semibold ${k.ok ? "text-navy-deep" : k.severity === "block" ? "text-danger-text" : "text-gold-text"}`}>{k.ok ? "OK" : k.detail}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        <div className="mt-6 flex justify-between border-t border-line-soft pt-4">
          <button className="btn-ghost" disabled={STEPS.indexOf(step) === 0} onClick={() => setStep(STEPS[STEPS.indexOf(step) - 1])}>Back</button>
          {STEPS.indexOf(step) < STEPS.length - 1 ? (
            <button className="btn-primary" onClick={async () => { if (dirty) await save(); setStep(STEPS[STEPS.indexOf(step) + 1]); }}>Save and continue</button>
          ) : (
            <button className="btn-primary" disabled={!dirty || saving} onClick={save}>Save draft</button>
          )}
        </div>
      </section>
    </div>
  );
}

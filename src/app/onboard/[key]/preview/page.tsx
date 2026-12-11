"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import SiteRenderer from "@/components/site/SiteRenderer";
import { MiniHeader } from "@/components/marketing/Brand";
import { ROOT_DOMAIN } from "@/lib/site-defaults";
import type { OnboardingView } from "@/lib/public";

export default function Preview({ params }: { params: { key: string } }) {
  const [v, setV] = useState<OnboardingView | null>(null);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [accept, setAccept] = useState(false);

  useEffect(() => {
    fetch(`/api/onboarding/${params.key}`).then((r) => r.json()).then(setV);
  }, [params.key]);

  async function submit() {
    setSending(true);
    setError("");
    const res = await fetch(`/api/onboarding/${params.key}/submit`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ acceptTerms: accept }) });
    const body = await res.json();
    setSending(false);
    if (!res.ok) return setError(body.error);
    setV(body);
  }

  if (!v) return null;
  const name = v.brandName || v.registeredName;

  if (v.status === "pending_review" || v.status === "approved") {
    return (
      <main className="min-h-screen bg-paper">
        <MiniHeader />
        <div className="mx-auto flex max-w-lg flex-col items-center gap-4 px-6 py-24 text-center">
          <span className="pill bg-gold-tint text-gold-text">{v.status === "approved" ? "APPROVED" : "IN REVIEW"}</span>
          <h1 className="font-serif text-3xl">{v.status === "approved" ? `${name} is approved` : "Sent for review"}</h1>
          <p className="leading-relaxed text-body">
            {v.status === "approved"
              ? "Your logins and your Studio link have been sent. Use Studio to add your doctors, photos and services, then generate your website."
              : <>We check every clinic before it goes live. You&apos;ll get your logins and a private Studio link at <strong>{v.email}</strong>, usually within one working day.</>}
          </p>
          <Link href="/" className="btn-ghost mt-4">Back to Radana</Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-paper">
      <MiniHeader right={<span className="text-xs">Step 2 of 2 · Preview</span>} />
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-6 py-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-serif text-3xl">This is the start of your website</h1>
            <p className="mt-1 text-body">
              It will live at <strong className="font-semibold">{v.subdomain}.{ROOT_DOMAIN}</strong> (or your own domain). After approval you&apos;ll add doctors, photos and services in Studio.
            </p>
          </div>
          <div className="flex gap-3">
            <Link href={`/onboard/${params.key}`} className="btn-ghost">Edit details</Link>
            <button onClick={submit} disabled={sending || !accept} className="btn-primary">{sending ? "Sending…" : "Submit for review"}</button>
          </div>
        </div>
        <label className="flex items-start gap-3 rounded-xl border border-line bg-white p-4 text-sm leading-relaxed">
          <input type="checkbox" className="mt-1" checked={accept} onChange={(e) => setAccept(e.target.checked)} />
          <span>I accept the <a href="/terms" target="_blank" rel="noopener">Terms of Service</a>, including how Radana processes the clinic&apos;s patient data on its behalf, and I have read the <a href="/privacy" target="_blank" rel="noopener">Privacy notice</a>, for {name}.</span>
        </label>
        {error && <p className="rounded-xl bg-danger-tint p-3 text-sm text-danger-text">{error}</p>}
        <div className="overflow-hidden rounded-2xl border border-line shadow-sm">
          <div className="flex items-center gap-2 border-b border-line bg-white px-4 py-2 text-xs text-muted">
            <span className="h-2.5 w-2.5 rounded-full bg-line" /><span className="h-2.5 w-2.5 rounded-full bg-line" /><span className="h-2.5 w-2.5 rounded-full bg-line" />
            <span className="ml-3 font-medium">{v.subdomain}.{ROOT_DOMAIN}</span>
          </div>
          <div className="max-h-[720px] overflow-y-auto">
            <SiteRenderer content={v.draft} siteKey="preview" preview />
          </div>
        </div>
      </div>
    </main>
  );
}

"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

/** Shown to the owner until they accept the current Terms of Service. */
export default function TermsBanner() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-gold-tint p-4 text-sm text-gold-text">
      <span>Please accept Radana&apos;s <a href="/terms" target="_blank" rel="noopener">Terms of Service</a> (including how we process your patients&apos; data for you) and read the <a href="/privacy" target="_blank" rel="noopener">Privacy notice</a>.</span>
      <span className="flex items-center gap-2">
        {err && <span role="alert" className="text-danger-text">{err}</span>}
        <button className="btn-primary" disabled={busy} onClick={async () => {
          setBusy(true);
          const res = await fetch("/api/studio/clinic/terms", { method: "POST" });
          setBusy(false);
          if (!res.ok) return setErr((await res.json().catch(() => ({}))).error || "Try again.");
          router.refresh();
        }}>I accept</button>
      </span>
    </div>
  );
}

"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

export default function Picker({ clinics }: { clinics: { id: string; name: string; suspended: boolean }[] }) {
  const router = useRouter();
  const [err, setErr] = useState("");
  async function pick(id: string) {
    setErr("");
    const res = await fetch("/api/studio/select", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tenantId: id }) });
    if (!res.ok) return setErr((await res.json().catch(() => ({}))).error || "Couldn't open that clinic.");
    router.push("/studio/site");
    router.refresh();
  }
  return (
    <div className="flex w-full flex-col gap-3">
      {clinics.map((c) => (
        <button key={c.id} onClick={() => pick(c.id)} disabled={c.suspended} className="card flex items-center justify-between p-5 text-left disabled:opacity-60">
          <span className="text-lg font-semibold">{c.name}</span>
          <span className="text-sm text-muted">{c.suspended ? "Paused. Contact Radana." : "Open →"}</span>
        </button>
      ))}
      {err && <p role="alert" className="text-sm text-danger-text">{err}</p>}
    </div>
  );
}

"use client";
// One-tap status moves for a row (doctor list, patient history).
import { useState } from "react";
import { useRouter } from "next/navigation";
import { call } from "./api";

export default function StatusButtons({ id, actions }: { id: string; actions: [string, string, "primary" | "ghost"][] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  return (
    <span className="flex flex-wrap items-center gap-2">
      {actions.map(([status, label, kind]) => (
        <button key={status} disabled={busy} className={kind === "primary" ? "btn-primary" : "btn-ghost"} onClick={async () => {
          setBusy(true); setErr("");
          const r = await call(`/api/studio/clinic/appointments/${id}`, "PATCH", { status });
          setBusy(false);
          if (!r.ok) return setErr(r.error);
          router.refresh();
        }}>{label}</button>
      ))}
      {err && <span role="alert" className="text-xs text-danger-text">{err}</span>}
    </span>
  );
}

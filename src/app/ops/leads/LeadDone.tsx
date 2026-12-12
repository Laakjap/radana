"use client";
import { useRouter } from "next/navigation";

export default function LeadDone({ at, done }: { at: string; done: boolean }) {
  const router = useRouter();
  return (
    <button className="text-xs underline" onClick={async () => {
      await fetch("/api/ops/leads", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ at, done: !done }) });
      router.refresh();
    }}>{done ? "Mark not done" : "Mark called"}</button>
  );
}

"use client";
import { Suspense, useEffect, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";

function Start() {
  const router = useRouter();
  const asked = useSearchParams().get("plan");
  const plan = asked === "website" || asked === "clinic_pro" ? asked : "clinic";
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    fetch("/api/onboarding/start", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ plan }) })
      .then((r) => r.json())
      .then((t) => router.replace(t.key ? `/onboard/${t.key}` : "/onboard/busy"));
  }, [router, plan]);
  return <p className="text-lg text-mist">Setting things up…</p>;
}

export default function OnboardStart() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-ink-deep">
      <Suspense fallback={null}>
        <Start />
      </Suspense>
    </main>
  );
}

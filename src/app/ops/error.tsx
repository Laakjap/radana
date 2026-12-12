"use client";
// Shown instead of a blank page when a Studio screen fails to load.
import { useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";

export default function OpsError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  // A server page error needs a fresh fetch from the server, not just a re-render.
  const router = useRouter();
  const [pending, start] = useTransition();
  const retry = () => start(() => { router.refresh(); reset(); });
  useEffect(() => { console.error(error); }, [error]);
  return (
    <main className="flex min-h-screen items-center justify-center bg-paper px-6">
      <div className="card flex max-w-md flex-col gap-4 p-6 text-center">
        <h1 className="font-serif text-2xl">This page didn&apos;t load</h1>
        <p className="text-body">Radana couldn&apos;t reach its database in time. Nothing you saved is lost. Try again in a minute; if it keeps happening, check Ops → Settings → System check{error.digest ? ` (code ${error.digest})` : ""}.</p>
        <div className="flex justify-center gap-2">
          <button className="btn-primary" disabled={pending} onClick={retry}>{pending ? "Trying…" : "Try again"}</button>
          <a className="btn-ghost" href="/ops">Back to Ops</a>
        </div>
      </div>
    </main>
  );
}

import { MiniHeader } from "@/components/marketing/Brand";

export default function StudioHome() {
  return (
    <main className="min-h-screen bg-paper">
      <MiniHeader />
      <div className="mx-auto flex max-w-lg flex-col gap-4 px-6 py-24 text-center">
        <h1 className="font-serif text-3xl">Radana Studio</h1>
        <p className="leading-relaxed text-body">
          Studio is where your clinic builds and edits its website. Open it from the private link we sent you on WhatsApp or email after your clinic was approved.
        </p>
        <p className="text-sm text-muted">Lost the link? Write to <a href="mailto:hello@radana.in">hello@radana.in</a> from your registered email and we&apos;ll send a new one.</p>
      </div>
    </main>
  );
}

import { LEGAL_STATUS, LEGAL_UPDATED } from "@/lib/legal";
import { Wordmark } from "@/components/marketing/Brand";

export function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="min-h-screen bg-paper text-[#181B1F]">
      <div role="note" className="border-b border-gold bg-gold-tint px-6 py-3 text-center text-sm font-semibold text-gold-text">
        {LEGAL_STATUS}. This page may change before Radana takes real patient data.
      </div>
      <header className="mx-auto flex max-w-[760px] items-center justify-between px-6 py-6">
        <Wordmark />
      </header>
      <article className="mx-auto max-w-[760px] px-6 pb-16 text-[16px] leading-relaxed text-body [&_h2]:mt-10 [&_h2]:font-serif [&_h2]:text-[24px] [&_h2]:text-[#181B1F] [&_li]:mt-2 [&_p]:mt-3 [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-6">
        <h1 className="font-serif text-[40px] leading-tight text-[#181B1F]">{title}</h1>
        <p className="text-sm text-muted">Last updated {LEGAL_UPDATED}</p>
        {children}
      </article>
      <LegalFooter />
    </main>
  );
}

/** Placeholder that must be filled in before the draft label comes off. */
export function ToFill({ children }: { children: React.ReactNode }) {
  return <mark className="rounded bg-gold-tint px-1 text-gold-text">[{children}]</mark>;
}

export function LegalFooter() {
  return (
    <footer className="mx-auto flex max-w-[760px] flex-wrap gap-5 border-t border-line px-6 py-6 text-sm text-muted">
      <a href="/">radana.in</a>
      <a href="/privacy">Privacy</a>
      <a href="/terms">Terms</a>
      <a href="mailto:hello@radana.in">hello@radana.in</a>
    </footer>
  );
}

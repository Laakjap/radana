import Link from "next/link";

export function Wordmark({ dark = false, tag = true }: { dark?: boolean; tag?: boolean }) {
  return (
    <Link href="/" className="flex items-baseline gap-2.5 no-underline">
      <span className={`font-serif text-[27px] tracking-tight ${dark ? "text-[#E9EAEA]" : "text-[#181B1F]"}`}>radana</span>
      {tag && <span className={`font-serif text-xs italic ${dark ? "text-gold-light" : "text-gold"}`}>Sanskrit for tooth</span>}
    </Link>
  );
}

export function MiniHeader({ right }: { right?: React.ReactNode }) {
  return (
    <header className="border-b border-ink-line bg-ink-deep">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-4">
        <Wordmark dark />
        <div className="flex items-center gap-3 text-sm text-mist">{right}</div>
      </div>
    </header>
  );
}

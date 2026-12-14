import Link from "next/link";
import { BRAND, DOTS, SPARKLE, dotColor, sparklePath } from "@/lib/brand/mark";

/** The 32-dot R. `tone`: gradient (light backgrounds) or white (dark backgrounds). */
export function RadanaMark({ tone = "gradient", className = "", style }: { tone?: "gradient" | "bright" | "white"; className?: string; style?: React.CSSProperties }) {
  return (
    <svg viewBox="-5 -7 73 92" className={className} style={style} role="img" aria-label="Radana">
      {DOTS.map(([x, y]) => <circle key={`${x}-${y}`} cx={x * 10} cy={y * 10} r={3.7} fill={tone === "white" ? "#FFFFFF" : dotColor(y, tone === "bright")} />)}
      <path d={sparklePath(SPARKLE[0] * 10, SPARKLE[1] * 10, 6.4)} fill={BRAND.gold} />
    </svg>
  );
}

/** The logo: the dotted R followed by "adana". Sized by font size (default 30px). */
export function Logo({ dark = false, size = 30, href = "/" }: { dark?: boolean; size?: number; href?: string | null }) {
  const body = (
    <span className="inline-flex items-baseline leading-none" style={{ fontSize: size }} aria-label="Radana">
      <RadanaMark tone={dark ? "bright" : "gradient"} style={{ height: "0.92em", width: "auto", marginRight: "0.03em", transform: "translateY(0.035em)" }} />
      <span aria-hidden className="font-sans font-extrabold" style={{ letterSpacing: "-0.035em", color: dark ? "#FFFFFF" : BRAND.navy, fontFamily: "'Plus Jakarta Sans Variable', 'Inter Variable', sans-serif" }}>adana</span>
    </span>
  );
  return href ? <Link href={href} className="no-underline">{body}</Link> : body;
}

export function Wordmark({ dark = false, tag = true }: { dark?: boolean; tag?: boolean }) {
  return (
    <span className="flex items-baseline gap-2.5">
      <Logo dark={dark} size={28} />
      {tag && <span className={`text-xs font-medium ${dark ? "text-teal-light" : "text-teal-deep"}`}>Sanskrit for tooth</span>}
    </span>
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

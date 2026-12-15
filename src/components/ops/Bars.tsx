// A small 30-day bar chart for the Ops command centre. Server-rendered SVG, no library.
export default function Bars({ title, values, labels, money = false, color = "#1F5FCC" }: { title: string; values: number[]; labels: string[]; money?: boolean; color?: string }) {
  const max = Math.max(1, ...values);
  const total = values.reduce((a, b) => a + b, 0);
  const W = 300, H = 72, gap = 2;
  const bw = (W - gap * (values.length - 1)) / values.length;
  const fmt = (n: number) => (money ? `₹${n.toLocaleString("en-IN")}` : n.toLocaleString("en-IN"));
  return (
    <div className="card p-4">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold text-ink">{title}</h3>
        <span className="text-xs text-muted">30 days</span>
      </div>
      <p className="mt-1 font-serif text-2xl text-ink">{fmt(total)}</p>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 h-[72px] w-full" role="img" aria-label={`${title}: ${fmt(total)} in 30 days`}>
        <line x1="0" x2={W} y1={H - 0.5} y2={H - 0.5} stroke="#D8E1EE" />
        {values.map((v, i) => {
          const h = v ? Math.max(3, (v / max) * (H - 6)) : 0;
          return (
            <rect key={i} x={i * (bw + gap)} y={H - h} width={bw} height={h} rx={1.5} fill={color} opacity={i === values.length - 1 ? 1 : 0.8}>
              <title>{`${labels[i]}: ${fmt(v)}`}</title>
            </rect>
          );
        })}
      </svg>
      <div className="mt-1 flex justify-between text-[11px] text-muted"><span>{labels[0]}</span><span>{labels.at(-1)}</span></div>
    </div>
  );
}

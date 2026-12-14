// The Radana mark: an R drawn from exactly 32 dots, one per adult tooth. One of them is the AI sparkle.
// Grid of 7 columns x 8 rows, 10 units apart. Used by the logo component and the app icon.

export const BRAND = {
  navy: "#0F2A5C",
  blue: "#1F6BE0",
  teal: "#12C2B0",
  gold: "#F2B33D",
} as const;

/** [column, row] of each dot. The sparkle sits at SPARKLE and counts as the 32nd. */
export const DOTS: [number, number][] = [
  [0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0],
  [0, 1], [1, 1], [6, 1],
  [0, 2], [1, 2], [6, 2],
  [0, 3], [1, 3], [2, 3], [3, 3], [4, 3], [5, 3], [6, 3],
  [0, 4], [1, 4], [3, 4],
  [0, 5], [1, 5], [4, 5],
  [0, 6], [1, 6], [5, 6],
  [0, 7], [1, 7], [6, 7],
];
export const SPARKLE: [number, number] = [6, 0];

/** Teal at the top row to blue at the bottom. `bright` is the version for dark backgrounds. */
export function dotColor(row: number, bright = false) {
  const a = bright ? [0x5f, 0xd8, 0xc9] : [0x12, 0xc2, 0xb0], b = bright ? [0x7d, 0xb2, 0xff] : [0x1f, 0x6b, 0xe0], t = row / 7;
  return "#" + a.map((v, i) => Math.round(v + (b[i] - v) * t).toString(16).padStart(2, "0")).join("");
}

/** A four-point star centred on (cx, cy), radius r. */
export function sparklePath(cx: number, cy: number, r: number) {
  const k = r * 0.28;
  return `M${cx} ${cy - r} Q${cx + k} ${cy - k} ${cx + r} ${cy} Q${cx + k} ${cy + k} ${cx} ${cy + r} Q${cx - k} ${cy + k} ${cx - r} ${cy} Q${cx - k} ${cy - k} ${cx} ${cy - r}Z`;
}

/** The mark as an SVG string (for the app icon and emails). */
export function markSvg({ dots = "gradient", size = 80, bg }: { dots?: "gradient" | string; size?: number; bg?: string } = {}) {
  // With a background the icon is square: 22 units of margin top and bottom, centred across.
  const py = bg ? 22 : 7, px = bg ? 27 : 5;
  const w = 60 + px * 2, h = 70 + py * 2;
  const c = DOTS.map(([x, y]) => `<circle cx="${px + x * 10}" cy="${py + y * 10}" r="3.7" fill="${dots === "gradient" ? dotColor(y) : dots}"/>`).join("");
  const s = `<path d="${sparklePath(px + SPARKLE[0] * 10, py + SPARKLE[1] * 10, 6.2)}" fill="${BRAND.gold}"/>`;
  const box = bg ? `<rect width="${w}" height="${h}" rx="${w * 0.22}" fill="${bg}"/>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${size}" height="${Math.round((size * h) / w)}">${box}${c}${s}</svg>`;
}

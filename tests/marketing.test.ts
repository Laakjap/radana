// BR-47: radana.in's own text passes the same advertising-wording check as clinic sites.
// Runs with the tests and before every build (npm run build runs the tests first).
import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { findAdRisk } from "@/lib/checks";

const root = path.resolve(__dirname, "..");
const FILES = ["src/app/page.tsx", "src/app/privacy/page.tsx", "src/app/terms/page.tsx", "src/components/marketing/DantyaDemo.tsx", "src/app/layout.tsx", "src/lib/demo.ts"];

/** Visible text only: string literals and JSX text, not class names or code. */
function visibleText(src: string) {
  const strings = Array.from(src.matchAll(/"([^"\\]{3,})"|`([^`]{3,})`/g)).map((m) => m[1] ?? m[2]);
  const jsx = Array.from(src.matchAll(/>([^<>{}]{3,})</g)).map((m) => m[1]);
  return [...strings, ...jsx].filter((t) => /\s/.test(t) && !/^[\w\-[\]:/.()#%,]+( [\w\-[\]:/.()#%,]+)*$/.test(t) || /[A-Z][a-z]+ [a-z]/.test(t));
}

describe("our own site's wording (BR-47)", () => {
  it("the check itself catches a risky claim in page text", () => {
    const sample = `const X = ["Pricing", "The best dentists in town"]; <p className="text-sm">Painless root canals, guaranteed</p>`;
    const words = visibleText(sample).flatMap((t) => findAdRisk(t));
    expect(words).toEqual(expect.arrayContaining(["best", "painless", "guaranteed"]));
  });

  for (const f of FILES) {
    it(`${f} has no risky advertising claims`, () => {
      const file = path.join(root, f);
      if (!fs.existsSync(file)) return;
      const hits = visibleText(fs.readFileSync(file, "utf8")).flatMap((t) => findAdRisk(t).map((w) => `"${w}" in: ${t.trim().slice(0, 80)}`));
      expect(hits).toEqual([]);
    });
  }
});

// Templates v2: Premium, Specialist and Multi-branch render, branches are cleaned, and booking carries the branch.
import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import SiteRenderer from "@/components/site/SiteRenderer";
import { DEMOS } from "@/lib/demo";
import { sanitizeSite } from "@/lib/site-ops";
import { siteChecks } from "@/lib/checks";
import { TEMPLATES } from "@/lib/site-defaults";

describe("templates v2", () => {
  it("offers six templates and renders each sample site", () => {
    expect(TEMPLATES.map((t) => t.id)).toEqual(["classic", "modern", "warm", "premium", "specialist", "multibranch"]);
    for (const key of ["demo-premium", "demo-specialist", "demo-multibranch"]) {
      const html = renderToStaticMarkup(SiteRenderer({ content: DEMOS[key], siteKey: key, preview: true }));
      expect(html).toContain(DEMOS[key].tagline);
      expect(html).toContain("Website and booking by Radana");
    }
    const multi = renderToStaticMarkup(SiteRenderer({ content: DEMOS["demo-multibranch"], siteKey: "x", preview: true }));
    for (const b of ["Indiranagar", "HSR Layout", "Whitefield"]) expect(multi).toContain(b);
    expect(renderToStaticMarkup(SiteRenderer({ content: DEMOS["demo-specialist"], siteKey: "x", preview: true }))).toContain("Areas of expertise");
  });

  it("keeps clean branches only, and warns when a multi-branch site has fewer than two", () => {
    const prev = DEMOS["demo-classic"];
    const s = sanitizeSite({ ...prev, template: "multibranch", branches: [{ name: "<b>HSR</b>", address: "4 Main", mapsLink: "javascript:alert(1)", phone: "9", hours: "10-8" }, { name: "" }] }, prev);
    expect(s.template).toBe("multibranch");
    expect(s.branches).toHaveLength(1);
    expect(s.branches![0].mapsLink).toBe("");
    expect(siteChecks(s).find((c) => c.label === "Branches")).toMatchObject({ ok: false, severity: "warn" });
    expect(sanitizeSite({ ...prev, template: "nope" }, prev).template).toBe(prev.template);
  });
});

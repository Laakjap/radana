// Privacy and Terms pages: draft label, facts kept in step with
// docs/PRIVACY-NOTICE-POINTS.md, and links from every place a patient or clinic sees.
import { setFeature } from "@/lib/features";
import { describe, it, expect } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import Privacy from "@/app/privacy/page";
import Terms from "@/app/terms/page";
import Home from "@/app/page";
import SiteRenderer from "@/components/site/SiteRenderer";
import { defaultSite } from "@/lib/site-defaults";
import { PRIVACY_URL, TERMS_URL } from "@/lib/legal";

const html = (el: React.ReactElement) => renderToStaticMarkup(el).replace(/<!-- -->/g, "").replace(/&#x27;/g, "'").replace(/&quot;/g, '"');

describe("Privacy and Terms pages", () => {
  it("both say at the top that they are a draft pending legal review, and aren't indexed", async () => {
    for (const [Page, mod] of [[Privacy, await import("@/app/privacy/page")], [Terms, await import("@/app/terms/page")]] as const) {
      const h = html(createElement(Page));
      expect(h.indexOf("Draft, pending legal review")).toBeGreaterThan(-1);
      expect(h.indexOf("Draft, pending legal review")).toBeLessThan(h.indexOf("<h1"));
      expect(mod.metadata.robots).toMatchObject({ index: false });
    }
  });

  it("the privacy notice states the facts in PRIVACY-NOTICE-POINTS.md", () => {
    const h = html(createElement(Privacy));
    for (const fact of [
      "deleted automatically 12 months after they arrive",
      "about 7 days",
      "AWS Mumbai region (ap-south-1)",
      "Vercel in Mumbai",
      "Zoho ZeptoMail from its India data centre",
      "Supabase (database), Vercel (hosting) and Zoho ZeptoMail (email delivery)",
      "New booking request, open Studio to view",
      "every request made from one phone number",
      "Data Protection Board of India",
      "one-way hash of a visitor's IP address",
    ]) expect(h, fact).toContain(fact);
  });

  it("radana.in's footer links to both pages, with either homepage version", async () => {
    const h = html(await Home());
    expect(h).toContain('href="/privacy"');
    expect(h).toContain('href="/terms"');
    expect(h).toContain("Every enquiry answered");
    await setFeature("home_v5", false);
    const old = html(await Home());
    expect(old).toContain("Run your whole dental clinic on");
    expect(old).toContain('href="/privacy"');
    await setFeature("home_v5", true);
  });

  it("every clinic site template links to both pages, and the consent tick links to the privacy notice", () => {
    expect(PRIVACY_URL).toBe("https://radana.in/privacy");
    expect(TERMS_URL).toBe("https://radana.in/terms");
    for (const template of ["classic", "modern", "warm"] as const) {
      const content = { ...defaultSite({ displayName: "Smile Care", phone: "9845012345" }), template };
      const h = html(createElement(SiteRenderer, { content, siteKey: "smilecare" }));
      const footer = h.slice(h.lastIndexOf("<footer"));
      expect(footer, template).toContain(`href="${PRIVACY_URL}"`);
      expect(footer, template).toContain(`href="${TERMS_URL}"`);
      const consent = h.slice(h.indexOf('type="checkbox"'), h.indexOf("</label>", h.indexOf('type="checkbox"')));
      expect(consent, template).toContain(`href="${PRIVACY_URL}"`);
    }
  });
});

describe("hashed visitor IPs (privacy notice)", () => {
  it("Production refuses to hash IPs without IP_HASH_SALT", async () => {
    const { visitorHash } = await import("@/lib/auth/crypto");
    const saved = { salt: process.env.IP_HASH_SALT, env: process.env.VERCEL_ENV };
    try {
      process.env.VERCEL_ENV = "production";
      delete process.env.IP_HASH_SALT;
      expect(() => visitorHash("1.2.3.4")).toThrow(/IP_HASH_SALT/);
      process.env.IP_HASH_SALT = "a-real-salt";
      expect(visitorHash("1.2.3.4")).toMatch(/^[0-9a-f]{32}$/);
      expect(visitorHash("1.2.3.4")).not.toContain("1.2.3.4");
    } finally {
      process.env.IP_HASH_SALT = saved.salt;
      if (saved.env === undefined) delete process.env.VERCEL_ENV; else process.env.VERCEL_ENV = saved.env;
    }
  });
});

describe("no third-party fonts (privacy notice)", () => {
  it("nothing in the app loads fonts from Google, and the notice doesn't claim it does", async () => {
    const fs = await import("fs");
    const path = await import("path");
    const root = path.resolve(__dirname, "..");
    const files: string[] = [];
    const walk = (d: string) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) e.isDirectory() ? walk(path.join(d, e.name)) : files.push(path.join(d, e.name)); };
    walk(path.join(root, "src"));
    files.push(path.join(root, "tailwind.config.ts"));
    for (const f of files) expect(fs.readFileSync(f, "utf8"), f).not.toMatch(/fonts\.googleapis|fonts\.gstatic/);
    expect(html(createElement(Privacy))).not.toMatch(/Google Fonts/);
  });
});

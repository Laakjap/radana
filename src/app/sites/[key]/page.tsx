import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import SiteRenderer from "@/components/site/SiteRenderer";
import SiteChat from "@/components/site/SiteChat";
import CustomSite from "@/components/site/CustomSite";
import { resolveSite, dentistJsonLd } from "@/lib/resolve";

export const dynamic = "force-dynamic";

type P = { params: { key: string }; searchParams: { preview?: string } };

export async function generateMetadata({ params, searchParams }: P): Promise<Metadata> {
  const r = await resolveSite(params.key, searchParams.preview);
  if (!r) return { title: "Not found" };
  const c = r.content;
  // BR-42: previews, demos and the /sites/<slug> testing path are never indexed.
  const viaHost = headers().get("x-radana-site-host") === "1";
  const noindex = r.isPreview || r.isDemo || !viaHost;
  return {
    title: c.seo.title || c.displayName,
    description: c.seo.description,
    alternates: r.isDemo ? undefined : { canonical: `${r.canonicalBase}/` },
    robots: noindex ? { index: false, follow: false } : { index: true, follow: true },
    openGraph: {
      title: c.seo.title || c.displayName,
      description: c.seo.description,
      type: "website",
      siteName: c.displayName,
      images: c.heroImageUrl ? [c.heroImageUrl] : c.logoUrl ? [c.logoUrl] : undefined,
    },
    icons: c.logoUrl ? { icon: c.logoUrl } : undefined,
  };
}

export default async function ClinicSite({ params, searchParams }: P) {
  const r = await resolveSite(params.key, searchParams.preview);
  if (!r) notFound();
  return (
    <>
      {r.isPreview && (
        <div className="sticky top-0 z-50 bg-[#141821] px-4 py-2 text-center text-[13px] font-semibold text-[#D9B871]">
          Private preview · not live yet · only people with this link can see it
        </div>
      )}
      {r.isDemo && (
        <div className="bg-[#141821] px-4 py-2 text-center text-[13px] text-[#D9B871]">
          Sample site with placeholder content · <a href="/" className="text-white">Back to Radana</a>
        </div>
      )}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(dentistJsonLd(r.content, `${r.canonicalBase}/`)).replace(/</g, "\\u003c") }}
      />
      {r.customHtml && !r.isPreview ? <CustomSite html={r.customHtml} content={r.content} siteKey={r.siteKey} preview={false} /> : <SiteRenderer content={r.content} siteKey={r.siteKey} preview={r.isPreview || r.isDemo} />}
      {/* "Ask us" AI chat: on live clinic sites and the sample sites, off in private previews or when the clinic turns it off. */}
      {!r.isPreview && r.content.aiChat !== false && (
        <SiteChat siteKey={r.siteKey} clinicName={r.content.displayName} accent={r.content.brandColor || "#1F5F8B"} phone={r.content.phone} whatsapp={r.content.whatsapp} mode={r.content.bookingMode} services={r.content.services} branches={(r.content.branches ?? []).map((b) => b.name)} />
      )}
    </>
  );
}

import { clinicPage } from "@/lib/auth/page-scope";
import SiteRenderer from "@/components/site/SiteRenderer";
import StudioMessage from "@/components/studio/Message";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false }, title: "Draft preview" };

// The clinic's own saved draft, behind the same clinic wall as the editor.
export default async function StudioPreview() {
  const { ctx, error } = await clinicPage();
  if (!ctx) return <StudioMessage title="Not available">{error}</StudioMessage>;
  return (
    <>
      <div className="sticky top-0 z-50 bg-[#141821] px-4 py-2 text-center text-[13px] font-semibold text-[#D9B871]">Draft preview. Patients can&apos;t see this until Radana publishes it.</div>
      <SiteRenderer content={ctx.tenant.site.draft} siteKey="preview" preview />
    </>
  );
}

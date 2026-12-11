import { notFound } from "next/navigation";
import { projectByReviewToken } from "@/lib/custom-sites";
import CustomSite from "@/components/site/CustomSite";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false }, title: "Website preview" };

export default async function ReviewView({ params }: { params: { token: string } }) {
  const f = await projectByReviewToken(params.token);
  if (!f) notFound();
  return <CustomSite html={f.latest.html} content={f.tenant.site.published ?? f.tenant.site.draft} siteKey={f.tenant.domain.subdomain || f.tenant.id} preview />;
}

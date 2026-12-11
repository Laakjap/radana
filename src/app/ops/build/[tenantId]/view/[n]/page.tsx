import { notFound } from "next/navigation";
import { requireOps } from "@/lib/auth/ops";
import { store } from "@/lib/store";
import CustomSite from "@/components/site/CustomSite";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false }, title: "Custom website preview" };

// Full-page preview of one version, shown in the Ops builder's frame.
export default async function ViewVersion({ params }: { params: { tenantId: string; n: string } }) {
  await requireOps();
  const t = await store.getTenant(params.tenantId);
  const p = t ? await store.clinic.getCustomSite(t.id) : null;
  const v = p ? (await store.clinic.listCustomVersions(p.id)).find((x) => x.n === Number(params.n)) : null;
  if (!t || !v) notFound();
  return <CustomSite html={v.html} content={t.site.published ?? t.site.draft} siteKey={t.domain.subdomain || t.id} preview />;
}

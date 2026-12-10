import { notFound } from "next/navigation";
import { store } from "@/lib/store";
import { requireOps } from "@/lib/auth/ops";
import SiteRenderer from "@/components/site/SiteRenderer";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false }, title: "Draft preview" };

// Ops' own view of a clinic's saved draft (no preview link needed).
export default async function OpsPreview({ params }: { params: { id: string } }) {
  await requireOps();
  const t = await store.getTenant(params.id);
  if (!t) notFound();
  return (
    <>
      <div className="sticky top-0 z-50 bg-[#141821] px-4 py-2 text-center text-[13px] font-semibold text-[#D9B871]">Draft preview (Ops). Patients can&apos;t see this.</div>
      <SiteRenderer content={t.site.draft} siteKey="preview" preview />
    </>
  );
}

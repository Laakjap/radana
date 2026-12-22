import Link from "next/link";
import { notFound } from "next/navigation";
import { Logo } from "@/components/marketing/Brand";
import TalkToDantya from "@/components/dantya/TalkToDantya";
import { DANTYA } from "@/lib/dantya/config";
import { featureOn } from "@/lib/features";

export const dynamic = "force-dynamic";
export const metadata = { title: `Talk to ${DANTYA.name} · Radana demo`, robots: { index: false, follow: false } };

export default async function DantyaPage() {
  if (!(await featureOn("dantya_demo"))) notFound();
  return (
    <main className="min-h-screen bg-paper">
      <header className="border-b border-line-soft bg-white">
        <div className="mx-auto flex max-w-[1000px] items-center justify-between px-6 py-4"><Logo size={28} /><Link href="/demo" className="text-sm font-semibold">Back to the demo</Link></div>
      </header>
      <TalkToDantya />
    </main>
  );
}

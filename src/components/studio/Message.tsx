import { MiniHeader } from "@/components/marketing/Brand";

export default function StudioMessage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="min-h-screen bg-paper">
      <MiniHeader />
      <div className="mx-auto flex max-w-md flex-col gap-4 px-6 py-20 text-center">
        <h1 className="font-serif text-3xl">{title}</h1>
        <div className="leading-relaxed text-body">{children}</div>
      </div>
    </main>
  );
}

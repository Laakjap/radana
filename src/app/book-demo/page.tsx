import { MiniHeader } from "@/components/marketing/Brand";
import BookDemo from "./BookDemo";

export const metadata = { title: "Book a 15-minute demo | Radana", description: "See Radana with your own clinic in mind. Leave your number and we'll call to fix a time." };

export default function BookDemoPage() {
  return (
    <main className="min-h-screen bg-paper">
      <MiniHeader />
      <div className="mx-auto flex max-w-lg flex-col gap-5 px-6 py-12">
        <div>
          <h1 className="font-serif text-3xl">Book a 15-minute demo</h1>
          <p className="pt-2 text-body">Leave your number and we&apos;ll call or WhatsApp you to fix a time.</p>
        </div>
        <BookDemo />
        <a href="/demo" className="text-sm font-semibold">Rather look around yourself? Try the live demo →</a>
      </div>
    </main>
  );
}

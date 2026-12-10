import type { Metadata } from "next";

export const metadata: Metadata = { title: "Not available", robots: { index: false, follow: false } };

// Shown for unpublished, offline (BR-28) and suspended sites, and unknown addresses.
export default function NotAvailable() {
  return (
    <main className="grid min-h-screen place-items-center bg-[#EFECE5] p-8 text-center text-[#141821]">
      <div>
        <h1 className="font-serif text-3xl">This website isn&apos;t available right now</h1>
        <p className="mt-3 text-sm text-[#4b5160]">Please check the address, or contact the clinic directly.</p>
      </div>
    </main>
  );
}

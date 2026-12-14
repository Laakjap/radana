import type { Metadata } from "next";
// Fonts are served from our own domain (Fontsource, SIL Open Font License), never
// from Google: visitors' browsers contact no third party for them.
import "@fontsource-variable/inter/wght.css";
import "@fontsource-variable/plus-jakarta-sans/wght.css";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(`https://${process.env.NEXT_PUBLIC_ROOT_DOMAIN || "radana.in"}`),
  title: "Radana — dental clinic software for India: website, front desk, doctors, bills and AI",
  description:
    "Run your whole dental clinic on one system: website and bookings, a chair calendar for reception, visit notes for doctors, bills and dues for the owner. Data stored in India.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

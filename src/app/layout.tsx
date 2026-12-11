import type { Metadata } from "next";
// Fonts are served from our own domain (Fontsource, SIL Open Font License), never
// from Google: visitors' browsers contact no third party for them.
import "@fontsource-variable/inter/wght.css";
import "@fontsource-variable/fraunces/opsz.css";
import "@fontsource-variable/fraunces/opsz-italic.css";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(`https://${process.env.NEXT_PUBLIC_ROOT_DOMAIN || "radana.in"}`),
  title: "Radana — websites and online booking for dental clinics in India",
  description:
    "Radana builds your dental clinic's website, gets it ready for Google and sends every booking request to your team. Edit it yourself; we check every change.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

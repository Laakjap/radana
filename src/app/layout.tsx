import type { Metadata } from "next";
// Fonts are served from our own domain (Fontsource, SIL Open Font License), never
// from Google: visitors' browsers contact no third party for them.
import "@fontsource-variable/inter/wght.css";
import "@fontsource-variable/fraunces/opsz.css";
import "@fontsource-variable/fraunces/opsz-italic.css";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(`https://${process.env.NEXT_PUBLIC_ROOT_DOMAIN || "radana.in"}`),
  title: "Radana — the AI front desk and clinic software for Indian dental clinics",
  description:
    "Radana answers every call with Dantya, its AI receptionist, and runs your front desk, consults, payments and clinic website from one login.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

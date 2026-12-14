import type { Config } from "tailwindcss";

// Radana palette (from the approved design canvas).
const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        // Brand v2 (14 Dec 2026), from the 32-dot R logo: navy, blue, teal, a gold sparkle, light blue-white grounds.
        ink: { DEFAULT: "#0F2A5C", deep: "#0B2049", soft: "#1A3A73", line: "#26487F" },
        paper: { DEFAULT: "#F3F7FC", soft: "#F8FAFD" },
        line: { DEFAULT: "#D8E1EE", soft: "#E8EEF6" },
        navy: { DEFAULT: "#1F5FCC", deep: "#174BA6", tint: "#E5EEFC" },
        gold: { DEFAULT: "#C98A1B", light: "#F2B33D", tint: "#FDF2DC", text: "#7A4E0C" },
        plum: { DEFAULT: "#7E4360", tint: "#EEE1E7", text: "#6A3651" },
        danger: { DEFAULT: "#AE3A2B", tint: "#F3E2DE", text: "#8C2E22" },
        // Pricing v3 homepage (14 Dec 2026): clinical teal and a clean near-white.
        teal: { DEFAULT: "#0E9384", deep: "#0B6F65", tint: "#DFF6F2", light: "#5FD8C9" },
        clinic: "#FFFFFF",
        body: "#475569",
        muted: "#64748B",
        mist: "#C5D3E6",
      },
      fontFamily: {
        // Headings. The class is still called font-serif; the face is Plus Jakarta Sans
        // (clean, upright, has the ₹ sign). Fraunces was dropped on 14 Dec 2026.
        serif: ["Plus Jakarta Sans Variable", "Inter Variable", "system-ui", "sans-serif"],
        sans: ["Inter Variable", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
export default config;

import type { Config } from "tailwindcss";

// Radana palette (from the approved design canvas).
const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        ink: { DEFAULT: "#141821", deep: "#101319", soft: "#232935", line: "#2B3240" },
        paper: { DEFAULT: "#EFECE5", soft: "#F6F4EF" },
        line: { DEFAULT: "#DCD8CE", soft: "#E9E6DD" },
        navy: { DEFAULT: "#33507A", deep: "#22385A", tint: "#E3E8F0" },
        gold: { DEFAULT: "#A97A2A", light: "#D9B871", tint: "#F1E7D2", text: "#6E4B16" },
        plum: { DEFAULT: "#7E4360", tint: "#EEE1E7", text: "#6A3651" },
        danger: { DEFAULT: "#AE3A2B", tint: "#F3E2DE", text: "#8C2E22" },
        // Pricing v3 homepage (14 Dec 2026): clinical teal and a clean near-white.
        teal: { DEFAULT: "#1F7A70", deep: "#155A52", tint: "#DCEDE9", light: "#8FD1C6" },
        clinic: "#F7F8F6",
        body: "#4B5259",
        muted: "#6A7076",
        mist: "#C3C7CD",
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

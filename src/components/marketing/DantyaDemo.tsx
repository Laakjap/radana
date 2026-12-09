"use client";
import { useState } from "react";

const SCRIPTS = {
  kn: {
    name: "Kannada",
    lines: [
      ["p", "Namaskara, hallu novu ide. Nale appointment sigutta?"],
      ["a", "Namaskara! Naanu Dantya, clinic-na AI sahayaki. Nale 11:30ge doctor free iddare. Book maadla?"],
      ["p", "Haudu, book maadi."],
      ["a", "Aaytu. WhatsApp-alli confirmation kalisiddini."],
    ],
  },
  hi: {
    name: "Hindi",
    lines: [
      ["p", "Hello, daant mein dard hai. Kal ka appointment milega?"],
      ["a", "Namaste! Main Dantya hoon, clinic ki AI sahayak. Kal 11:30 baje doctor free hain. Book kar doon?"],
      ["p", "Haan, kar dijiye."],
      ["a", "Ho gaya. WhatsApp par confirmation bhej diya hai."],
    ],
  },
  en: {
    name: "English",
    lines: [
      ["p", "Hi, I have tooth pain. Can I come in tomorrow?"],
      ["a", "Hello! I'm Dantya, the clinic's AI assistant. The doctor is free tomorrow at 11:30. Shall I book it?"],
      ["p", "Yes, please."],
      ["a", "Done. I've sent the confirmation on WhatsApp."],
    ],
  },
} as const;

const BARS = [30, 55, 40, 80, 62, 95, 70, 45, 88, 60, 35, 72, 90, 50, 66, 40, 82, 58, 30, 64, 92, 48, 74, 38, 86, 56, 42, 78, 60, 34, 70, 52, 84, 44, 62, 36];

export default function DantyaDemo() {
  const [lang, setLang] = useState<keyof typeof SCRIPTS>("kn");
  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex flex-col gap-3.5 rounded-3xl border border-ink-line bg-[#1A1F28] p-5 sm:p-6">
        <div className="flex items-center justify-between text-[13px] text-mist">
          <span className="flex items-center gap-2">
            <span className="h-2 w-2 animate-pulse rounded-full bg-[#E07A5F]" />
            Incoming call · 9:12 pm · clinic closed
          </span>
          <span className="font-semibold text-gold-light">Dantya answering</span>
        </div>
        <div className="flex h-11 items-end gap-1" aria-hidden>
          {BARS.map((h, i) => (
            <span key={i} className="flex-1 rounded-[3px] bg-gold-light" style={{ height: `${h}%`, opacity: i < 24 ? 1 : 0.35 }} />
          ))}
        </div>
        <div className="flex gap-2 text-[13px] font-semibold" role="group" aria-label="Call language">
          {(Object.keys(SCRIPTS) as (keyof typeof SCRIPTS)[]).map((k) => (
            <button
              key={k}
              onClick={() => setLang(k)}
              aria-pressed={k === lang}
              className={`rounded-full border px-3.5 py-2 ${k === lang ? "border-gold-light bg-gold-light text-ink-deep" : "border-[#3A4250] text-mist hover:text-white"}`}
            >
              {SCRIPTS[k].name}
            </button>
          ))}
        </div>
        <div className="flex flex-col gap-2.5 text-[15px] leading-snug">
          {SCRIPTS[lang].lines.map(([who, text], i) => (
            <div
              key={`${lang}-${i}`}
              className={
                who === "p"
                  ? "max-w-[82%] self-start rounded-[14px_14px_14px_4px] bg-ink-soft px-3.5 py-2.5 text-[#E9EAEA]"
                  : "max-w-[82%] self-end rounded-[14px_14px_4px_14px] bg-navy px-3.5 py-2.5 text-white"
              }
            >
              {text}
            </div>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2.5 text-[13px]">
        {[
          ["Booked", "Thu 11:30 · Chair 1"],
          ["WhatsApp sent", "Confirmation + map"],
          ["Summary saved", "For reception at 9 am"],
        ].map(([h, d]) => (
          <div key={h} className="rounded-2xl border border-ink-line bg-[#1A1F28] p-3 text-mist">
            <strong className="block text-sm text-[#E9EAEA]">{h}</strong>
            {d}
          </div>
        ))}
      </div>
    </div>
  );
}

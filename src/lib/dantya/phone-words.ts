// Finds a mobile number in speech ("nine eight four five zero…", "98450 12345") and hides it,
// so the number is read by our own code and never sent to the AI.
import { normalizePhone } from "../phone";

// Each line: English, Hindi, Hindi typed in English letters, English words as Hindi recognisers write them.
const WORDS = [
  "zero oh शून्य ज़ीरो जीरो shunya", "one एक ek वन", "two दो do टू", "three तीन teen थ्री", "four चार char chaar फोर फ़ोर",
  "five पांच पाँच panch paanch फाइव फ़ाइव", "six छह छः छे chhe che chhah सिक्स", "seven सात saat सेवन", "eight आठ aath एट", "nine नौ nau नाइन",
];
const DIGIT: Record<string, string> = {};
WORDS.forEach((line, n) => line.split(" ").forEach((w) => { DIGIT[w.normalize("NFC")] = String(n); }));
const REPEAT: Record<string, number> = { double: 2, triple: 3, "डबल": 2, "ट्रिपल": 3 };
export const PHONE_MARK = "[phone number]";

/** Turns runs of five or more spoken digits into figures; "one tooth" is left alone. */
function figures(text: string) {
  const words = text.split(/(\s+|,|-)/);
  let out = "", run = "", raw = "", times = 1;
  const flush = () => { out += run.length >= 5 ? `${run} ` : raw; run = ""; raw = ""; times = 1; };
  for (const w of words) {
    const k = w.toLowerCase().replace(/[.।]$/, "");
    if (/^(\s+|,|-|)$/.test(w)) { if (run || raw) raw += w; else out += w; }
    else if (REPEAT[k]) { times = REPEAT[k]; raw += w; }
    else if (DIGIT[k] || /^\d+$/.test(k)) { run += (DIGIT[k] ?? k).repeat(times); raw += w; times = 1; }
    else { flush(); out += w; }
  }
  flush();
  return out;
}

export function takePhone(textIn: string): { text: string; phone: string | null; partial: boolean } {
  const text = figures(textIn.normalize("NFC").replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x966)));
  let phone: string | null = null, partial = false;
  const masked = text.replace(/\+?\d(?:[\s,.-]*\d){5,}/g, (m) => {
    const p = normalizePhone(m);
    if (p) phone = p; else partial = true;
    return PHONE_MARK;
  });
  return { text: masked, phone, partial: partial && !phone };
}

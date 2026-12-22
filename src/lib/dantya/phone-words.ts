// Finds a mobile number in speech ("nine eight four five zero…", "98450 12345") and hides it,
// so the number is read by our own code and never sent to the AI.
import { normalizePhone } from "../phone";

const DIGIT: Record<string, string> = {
  zero: "0", oh: "0", one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9",
};
const REPEAT: Record<string, number> = { double: 2, triple: 3 };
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
  const text = figures(textIn);
  let phone: string | null = null, partial = false;
  const masked = text.replace(/\+?\d(?:[\s,.-]*\d){5,}/g, (m) => {
    const p = normalizePhone(m);
    if (p) phone = p; else partial = true;
    return PHONE_MARK;
  });
  return { text: masked, phone, partial: partial && !phone };
}

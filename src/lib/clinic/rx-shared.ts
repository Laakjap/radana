// Shared by the server and the doctor's screen (no database access here).
import type { RxLine } from "./types";

// Allergy words a dental clinic records, and medicine names that belong to them.
// A warning only: the doctor decides.
const ALLERGY_GROUPS: [RegExp, string[]][] = [
  [/penicillin|amoxi|ampicillin/i, ["penicillin", "amoxicillin", "amoxycillin", "ampicillin", "augmentin", "amoxyclav", "clavam", "mox"]],
  [/nsaid|aspirin|ibuprofen|diclofenac|painkiller/i, ["aspirin", "ibuprofen", "brufen", "diclofenac", "voveran", "aceclofenac", "zerodol", "ketorolac", "naproxen", "nimesulide", "combiflam"]],
  [/sulfa|sulpha/i, ["sulfa", "sulpha", "cotrimoxazole", "septran", "bactrim"]],
  [/metronidazole|flagyl/i, ["metronidazole", "flagyl", "metrogyl"]],
  [/erythro|azithro|clarithro|macrolide/i, ["erythromycin", "azithromycin", "azithral", "clarithromycin"]],
  [/lignocaine|lidocaine|local anaes|local anes/i, ["lignocaine", "lidocaine", "xylocaine"]],
];

/** Lines whose medicine may clash with the patient's recorded alerts. */
export function allergyWarnings(alerts: string, lines: RxLine[]): string[] {
  const a = alerts.toLowerCase();
  if (!a.trim()) return [];
  const out: string[] = [];
  for (const l of lines) {
    const m = l.medicine.toLowerCase();
    const group = ALLERGY_GROUPS.find(([re, names]) => re.test(a) && names.some((n) => m.includes(n)));
    // Also: any word of 5+ letters from the alerts appearing in the medicine name.
    const word = a.split(/[^a-z]+/).find((w) => w.length >= 5 && m.includes(w));
    if (group || word) out.push(`${l.medicine}: check against the patient's alert ("${alerts.trim().slice(0, 80)}")`);
  }
  return out;
}


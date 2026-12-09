// Radana onboarding assistant: a conversational flow that fills the same
// fields as the plain form. Rule-based extraction (no API key needed).
// To use an LLM later, replace extractFromReply with a structured-output call
// against the same field list.

export interface ClinicFields {
  registeredName?: string;
  brandName?: string;
  contactNumber?: string;
  email?: string;
  location?: string;
  mapsLink?: string;
}

export const FIELD_ORDER: (keyof ClinicFields)[] = ["registeredName", "brandName", "contactNumber", "email", "location", "mapsLink"];

export const FIELD_LABELS: Record<keyof ClinicFields, string> = {
  registeredName: "Registered clinic name",
  brandName: "Name patients know you by",
  contactNumber: "Clinic phone number",
  email: "Email for your Radana account",
  location: "Area and city",
  mapsLink: "Google Maps link",
};

const PROMPTS: Record<keyof ClinicFields, string> = {
  registeredName: "What's your clinic's registered name?",
  brandName: "And the name patients know you by? It can be the same.",
  contactNumber: "What's the best phone number for the clinic?",
  email: "Which email should we use for your Radana account?",
  location: "Where is the clinic? Area and city is enough.",
  mapsLink: "Do you have a Google Maps link for the clinic? Paste it, or type 'skip' and we'll add it later.",
};

export function nextPrompt(filled: ClinicFields) {
  for (const f of FIELD_ORDER) if (filled[f] === undefined) return { field: f, prompt: PROMPTS[f] };
  return { field: null as keyof ClinicFields | null, prompt: "That's everything. Want to see a preview of your clinic?" };
}

export function extractFromReply(field: keyof ClinicFields, text: string): string {
  const t = text.trim();
  if (field === "mapsLink") {
    if (/^skip$/i.test(t)) return "";
    const m = t.match(/https?:\/\/\S+/);
    return m ? m[0] : t;
  }
  if (field === "email") return t.match(/[\w.+-]+@[\w-]+\.[\w.-]+/)?.[0] ?? t;
  if (field === "contactNumber") return t.match(/[+\d][\d\s-]{7,}/)?.[0]?.trim() ?? t;
  if (field === "brandName" && /^(same|same as above|same name)$/i.test(t)) return "__SAME__";
  return t;
}

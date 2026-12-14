import type { SiteContent, Service, Faq } from "./types";

export const uid = () =>
  (globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36));

export const token = () =>
  Array.from(globalThis.crypto.getRandomValues(new Uint8Array(18)))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

// Starter catalog the clinic picks from in Studio, then edits.
export const STARTER_SERVICES: Omit<Service, "id">[] = [
  { title: "Root canal treatment", short: "Save a painful tooth, usually over one to three visits.", priceFrom: "" },
  { title: "Dental implants", short: "A fixed replacement for missing teeth, planned with you step by step.", priceFrom: "" },
  { title: "Gum care", short: "Treatment for bleeding gums and gum disease.", priceFrom: "" },
  { title: "Crowns and bridges", short: "Metal, ceramic or zirconia, matched to your teeth.", priceFrom: "" },
  { title: "Braces and aligners", short: "Straighter teeth for children and adults.", priceFrom: "" },
  { title: "Cleaning and check-ups", short: "Routine care to catch problems early.", priceFrom: "" },
  { title: "Tooth-coloured fillings", short: "Repair decay with fillings that match your teeth.", priceFrom: "" },
  { title: "Kids' dentistry", short: "Gentle first visits and preventive care for children.", priceFrom: "" },
  { title: "Wisdom tooth removal", short: "Safe removal of painful or impacted wisdom teeth.", priceFrom: "" },
  { title: "Dentures", short: "Complete, partial and flexible dentures.", priceFrom: "" },
];

export const FAQ_BANK: Omit<Faq, "id">[] = [
  { q: "Do I need an appointment?", a: "Appointments are preferred so we can give you time, but walk-ins are welcome when a chair is free." },
  { q: "Is a root canal painful?", a: "It is done under local anaesthesia. Most patients feel pressure rather than pain, and relief from the toothache follows." },
  { q: "How often should I get a check-up?", a: "Every six months for most people. Your dentist may suggest a different interval." },
  { q: "Do you treat children?", a: "Yes. We see children from their first tooth onwards." },
  { q: "What payment methods do you accept?", a: "UPI, cards and cash." },
  { q: "What should I do in a dental emergency?", a: "Call us straight away. For swelling, bleeding that will not stop, or an injury, we will see you as soon as possible." },
];

// "HSR Layout, Bengaluru" -> { area: "HSR Layout", city: "Bengaluru" }
export function splitLocation(loc: string) {
  const parts = loc.split(",").map((x) => x.trim()).filter(Boolean);
  if (parts.length < 2) {
    const only = parts[0] || "";
    return /^(bangalore|bengaluru)$/i.test(only) ? { area: "", city: "Bengaluru" } : { area: only, city: "Bengaluru" };
  }
  const city = parts.pop()!;
  return { area: parts.join(", "), city: /^bangalore$/i.test(city) ? "Bengaluru" : city };
}

export function defaultSite(seed: { displayName?: string; phone?: string; email?: string; area?: string; mapsLink?: string; logoUrl?: string }): SiteContent {
  const name = seed.displayName || "Your Clinic";
  const { area, city } = splitLocation(seed.area || "");
  return {
    template: "classic",
    brandColor: "#1F5F8B",
    displayName: name,
    tagline: "Gentle, unhurried dental care for the whole family.",
    about: "",
    logoUrl: seed.logoUrl || "",
    heroImageUrl: "",
    gallery: [],
    address: "",
    area,
    city,
    mapsLink: seed.mapsLink || "",
    phone: seed.phone || "",
    whatsapp: seed.phone || "",
    email: seed.email || "",
    hours: "Mon–Sat 10:00 am–1:30 pm, 4:00 pm–8:30 pm",
    sundayRule: "Sunday by appointment",
    doctors: [],
    services: STARTER_SERVICES.slice(0, 6).map((s) => ({ ...s, id: uid() })),
    stories: [],
    faqs: FAQ_BANK.slice(0, 4).map((f) => ({ ...f, id: uid() })),
    bookingMode: "whatsapp",
    showDantyaLine: false,
    seo: {
      title: area ? `Dental clinic in ${area}, ${city} | ${name}` : `${name} | Dental clinic in ${city}`,
      description: `Root canals, implants, braces and family dentistry${area ? ` in ${area}` : ""}. Book online or call us.`,
      keywords: "",
    },
  };
}

export const TEMPLATES = [
  { id: "classic", name: "Classic", blurb: "Calm and trusted. For family practices.", defaultColor: "#1F5F8B" },
  { id: "modern", name: "Modern", blurb: "Bold and clinical. For implant and specialty centres.", defaultColor: "#0E9F8E" },
  { id: "warm", name: "Warm", blurb: "Friendly and soft. For kids and family clinics.", defaultColor: "#C8553D" },
  { id: "premium", name: "Premium", blurb: "Dark with gold, large photos. For implant, cosmetic and high-end clinics.", defaultColor: "#C8A45C" },
  { id: "specialist", name: "Specialist", blurb: "The doctor first: credentials, expertise and cases. For ortho, perio and implant specialists.", defaultColor: "#1F5FCC" },
  { id: "multibranch", name: "Multi-branch", blurb: "Several locations, each with its address, timings and phone, and booking by branch.", defaultColor: "#0E9384" },
] as const;

export const ROOT_DOMAIN = process.env.NEXT_PUBLIC_ROOT_DOMAIN || "radana.in";

export function slugify(s: string) {
  return s
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

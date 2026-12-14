// Built-in sample sites for the marketing page (/sites/demo-classic etc.).
// Clearly fictional: no real clinic, doctor or patient.
import type { SiteContent, TemplateId } from "./types";
import { defaultSite, STARTER_SERVICES, FAQ_BANK } from "./site-defaults";

const base = (template: TemplateId, color: string, name: string, tagline: string): SiteContent => ({
  ...defaultSite({ displayName: name, area: "Indiranagar", phone: "+91 90000 00000" }),
  template,
  brandColor: color,
  tagline,
  about: `${name} is a sample clinic used to show what a Radana website looks like. Every word, photo and doctor here is placeholder content that a real clinic replaces in Studio.`,
  address: "12, Sample Road",
  showDantyaLine: false,
  doctors: [
    { id: "d1", name: "Dr. Sample Founder", qualifications: "BDS, MDS (Endodontics)", regNo: "Sample", bio: "Founder and lead specialist. Placeholder bio.", photoUrl: "", videoUrl: "", role: "specialist" },
    { id: "d2", name: "Dr. Sample Consultant", qualifications: "MDS (Orthodontics)", regNo: "Sample", bio: "Visiting consultant. Placeholder bio.", photoUrl: "", videoUrl: "", role: "consultant" },
  ],
  services: STARTER_SERVICES.slice(0, 6).map((s, i) => ({ ...s, id: `s${i}` })),
  faqs: FAQ_BANK.slice(0, 4).map((f, i) => ({ ...f, id: `f${i}` })),
  stories: [],
});

export const DEMOS: Record<string, SiteContent> = {
  "demo-classic": base("classic", "#1F5F8B", "Sample Family Dental", "Gentle, unhurried dental care for the whole family."),
  "demo-modern": base("modern", "#4FD1C5", "Sample Implant Centre", "Precision dentistry, explained at every step."),
  "demo-warm": base("warm", "#C8553D", "Sample Smiles", "Smiles for every age."),
  "demo-premium": base("premium", "#C8A45C", "Sample Aesthetic Dentistry", "Considered dentistry, designed around you."),
  "demo-specialist": { ...base("specialist", "#1F5FCC", "Sample Perio and Implant Clinic", "Gum care and implants by a specialist."), doctors: [{ id: "d1", name: "Dr. Sample Specialist", qualifications: "BDS, MDS (Periodontics), Fellowship in Implantology", regNo: "Sample", bio: "Placeholder bio: years in practice, focus, training and what patients can expect at the first visit.", photoUrl: "", videoUrl: "", role: "specialist" }] },
  "demo-multibranch": { ...base("multibranch", "#0E9384", "Sample Dental Care", "Three clinics across the city, one standard of care."), branches: [
    { id: "b1", name: "Indiranagar", address: "12, Sample Road, Indiranagar", mapsLink: "", phone: "+91 90000 00001", hours: "Mon–Sat 10:00–8:00" },
    { id: "b2", name: "HSR Layout", address: "4, Sample Main, HSR Layout", mapsLink: "", phone: "+91 90000 00002", hours: "Mon–Sat 9:30–7:30" },
    { id: "b3", name: "Whitefield", address: "88, Sample Avenue, Whitefield", mapsLink: "", phone: "+91 90000 00003", hours: "Mon–Sun 10:00–7:00" },
  ] },
};

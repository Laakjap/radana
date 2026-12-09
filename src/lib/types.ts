// Core data model for Radana. One "tenant" = one clinic.
// Everything a clinic owns (onboarding details, plan, website, domain) lives on
// the tenant record so the JSON store and the Supabase store stay 1:1.

export type TenantStatus =
  | "draft" // onboarding in progress
  | "pending_review" // submitted, waiting for Ops
  | "changes_requested" // sent back to the clinic with notes
  | "approved" // approved, logins issued, site can go live
  | "rejected"
  | "suspended";

export type Plan = "core" | "ai";
export type TemplateId = "classic" | "modern" | "warm";
export type BookingMode = "slots" | "whatsapp" | "call";

export interface Doctor {
  id: string;
  name: string;
  qualifications: string;
  regNo: string; // dental council registration number
  bio: string;
  photoUrl: string;
  videoUrl: string;
  role: "specialist" | "consultant";
}

export interface Service {
  id: string;
  title: string;
  short: string;
  priceFrom: string; // optional, shown only if filled
}

export interface Story {
  id: string;
  firstName: string;
  text: string;
  consent: boolean; // patient agreed to be shown
}

export interface Faq {
  id: string;
  q: string;
  a: string;
}

export interface SiteSeo {
  title: string; // home page <title>
  description: string; // meta description
  keywords: string; // comma separated, for our own reference
}

export interface SiteContent {
  template: TemplateId;
  brandColor: string;
  displayName: string;
  tagline: string;
  about: string;
  logoUrl: string;
  heroImageUrl: string;
  gallery: string[]; // image URLs
  address: string;
  area: string;
  city: string;
  mapsLink: string;
  phone: string;
  whatsapp: string;
  email: string;
  hours: string; // free text, e.g. "Mon–Sat 10:00–1:30, 4:00–8:30"
  sundayRule: string;
  doctors: Doctor[];
  services: Service[];
  stories: Story[];
  faqs: Faq[];
  bookingMode: BookingMode;
  showDantyaLine: boolean; // "Call us, answered 24/7"
  seo: SiteSeo;
}

export interface SiteVersion {
  id: string;
  publishedAt: string;
  publishedBy: string;
  content: SiteContent;
}

export interface SiteState {
  draft: SiteContent;
  published: SiteContent | null;
  versions: SiteVersion[]; // newest first, capped
  pendingReview: boolean; // clinic submitted draft changes for Ops to publish
  previewToken: string; // lets the clinic see the private draft
  lastGeneratedAt: string | null;
}

export interface DomainState {
  subdomain: string; // slug, e.g. "smilecare" -> smilecare.radana.in
  customDomain: string; // e.g. www.smilecare.in
  customVerified: boolean;
}

export interface Modules {
  tool: boolean;
  website: boolean;
  voice: boolean;
}

export interface Tenant {
  id: string;
  status: TenantStatus;
  createdAt: string;
  updatedAt: string;
  // onboarding fields (from the original Cusp prototype)
  registeredName: string;
  brandName: string;
  contactNumber: string;
  email: string;
  logoUrl: string;
  location: string;
  mapsLink: string;
  plan: Plan;
  carePlan: boolean; // paid website maintenance + SEO
  modules: Modules;
  submittedAt: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
  credentialsIssued: boolean;
  tempPassword: string | null;
  studioToken: string; // magic link token for the clinic's Studio
  domain: DomainState;
  site: SiteState;
}

export interface BookingRequest {
  id: string;
  tenantId: string;
  createdAt: string;
  name: string;
  phone: string;
  need: string;
  preferredTime: string;
  source: "website" | "dantya" | "desk";
  status: "new" | "contacted" | "booked" | "closed";
}

export interface AuditEntry {
  id: string;
  tenantId: string | null;
  at: string;
  actor: string; // "ops", "clinic", "system"
  action: string;
}

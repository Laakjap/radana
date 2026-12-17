// Core data model for Radana. One "tenant" = one clinic (an AALY "clinics"
// record plus its "sites" record; AALY itself has one workspace for all clinics).
// Studio people are Logins joined to clinics by Memberships (docs/ARCHITECTURE.md).

export type TenantStatus =
  | "draft" // onboarding in progress
  | "pending_review" // submitted, waiting for Ops
  | "changes_requested" // sent back to the clinic with notes
  | "approved" // approved, owner login issued, site can go live
  | "rejected"
  | "suspended";

// website / clinic / clinic_pro: pricing v2 (src/lib/plans.ts). core and ai: earlier plans, still valid.
export type Plan = "website" | "clinic" | "clinic_pro" | "core" | "ai";
export type CarePlan = "none" | "basic" | "growth";
export type TemplateId = "classic" | "modern" | "warm" | "premium" | "specialist" | "multibranch";

/** One location of a multi-branch clinic (Multi-branch template). */
export interface Branch { id: string; name: string; address: string; mapsLink: string; phone: string; hours: string }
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
  /** The "Ask us" AI chat for patients on the website. Older drafts have none: on by default. */
  aiChat?: boolean;
  seo: SiteSeo;
  /** Multi-branch template only. Older drafts have none. */
  branches?: Branch[];
}

export interface SiteVersion {
  id: string;
  tenantId: string;
  version: number;
  publishedAt: string;
  publishedBy: string;
  content: SiteContent;
}

export interface SiteState {
  draft: SiteContent;
  published: SiteContent | null;
  pendingReview: boolean; // clinic submitted draft changes for Ops to publish
  submittedAt: string | null;
  offline: boolean; // Ops took the site offline (content kept)
  previewTokenHash: string; // sha256 of the private preview token
  publishedAt: string | null;
  version: number; // last published version number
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
  location: string; // "Area, City" as typed at onboarding
  area: string;
  city: string;
  mapsLink: string;
  plan: Plan;
  dantyaInterest: boolean;
  carePlan: CarePlan;
  modules: Modules;
  submittedAt: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
  source: "onboarding" | "ops";
  onboardingKeyHash: string; // sha256 of the prospect's private onboarding key
  domain: DomainState;
  site: SiteState;
  // Terms of Service accepted for the clinic (version, when, by whom: onboarding email or Studio login)
  terms: { version: string; acceptedAt: string | null; acceptedBy: string };
}

export type BookingStatus = "new" | "contacted" | "booked" | "closed";

export interface BookingRequest {
  id: string;
  tenantId: string;
  receivedAt: string; // set by our server only (BR-64)
  name: string;
  phone: string; // normalised +91XXXXXXXXXX (BR-65)
  need: string;
  preferredTime: string;
  message: string;
  mode: BookingMode;
  consent: boolean;
  source: "website" | "dantya" | "desk";
  status: BookingStatus;
}

export type ActorType = "ops" | "login" | "system" | "public";

export interface AuditEntry {
  id: string;
  tenantId: string | null;
  at: string;
  actorType: ActorType;
  actorLoginId: string | null;
  actorLabel: string; // login email or "Ops"; display only
  action: string; // never contains patient details (BR-50)
}

export interface Login {
  id: string;
  email: string; // lowercase (BR-56)
  name: string;
  passwordHash: string; // argon2id; "" until the setup link is used
  status: "active" | "disabled";
  failedAttempts: number;
  lockedUntil: string | null;
  sessionVersion: number;
  lastSignInAt: string | null;
}

// owner: everything; reception: front desk; doctor: own patients and notes; staff: website editing only.
export type MembershipRole = "owner" | "staff" | "reception" | "doctor";

export interface Membership {
  id: string;
  loginId: string;
  tenantId: string;
  role: MembershipRole;
}

export interface StudioLink {
  id: string;
  loginId: string;
  tokenHash: string;
  purpose: "setup" | "reset";
  status: "active" | "used" | "revoked";
  expiresAt: string;
  usedAt: string | null;
}

export interface CareCheck {
  id: string;
  tenantId: string;
  month: string; // first day of month, YYYY-MM-01
  items: Record<string, boolean>;
  notes: string;
  status: "open" | "done";
  completedAt: string | null;
}

export interface SubdomainHold {
  id: string;
  name: string;
  releasedAt: string;
  holdUntil: string;
  fromTenantId: string | null;
}

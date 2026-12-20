// Email wording, shared by every backend.
// Rule (BR-50, tightened 2026-12-09): no email ever contains patient details.
// The clinic's booking email only says a request arrived and links to Studio;
// Ops emails carry the clinic name and the action only. The one secret an email
// may carry is a password link (`secret.link`), which is never stored.
type Data = Record<string, string>;
type T = { keys: string[]; subject: (d: Data) => string; text: (d: Data, s: Data) => string };

export const TEMPLATES: Record<string, T> = {
  booking_new: {
    keys: ["studioLink"],
    subject: () => "New booking request",
    text: (d) => `New booking request, open Studio to view:\n\n${d.studioLink}`,
  },
  studio_reset: {
    keys: [],
    subject: () => "Your Radana Studio password link",
    text: (_d, s) => `Use this link to choose a new Studio password. It works once and expires in 1 hour:\n\n${s.link}\n\nIf you didn't ask for this, ignore this email; your password stays the same.`,
  },
  studio_invite: {
    keys: ["clinic", "role"],
    subject: (d) => `${d.clinic} added you to Radana`,
    text: (d, s) => `${d.clinic} added you to Radana Clinic as ${d.role}. Use this link to choose your password. It works once and expires in 7 days:\n\n${s.link}\n\nThen sign in at the same address with this email.`,
  },
  ops_lead: {
    keys: ["clinic"],
    subject: (d) => `New lead from the radana.in chat: ${d.clinic}`,
    text: (d) => `${d.clinic} left a number in the radana.in chat. See Ops → Leads to call them.`,
  },
  ops_onboarding_submitted: {
    keys: ["clinic"],
    subject: (d) => `${d.clinic}: onboarding submitted`,
    text: (d) => `${d.clinic} submitted onboarding for review.`,
  },
  ops_alert: {
    keys: ["count", "summary"],
    subject: (d) => `Radana: ${d.count} server error(s) in the last 30 minutes`,
    text: (d) => `Errors are being recorded on radana.in. Latest:\n\n${d.summary}\n\nSee Ops → Settings → Recent errors. If a new feature is causing it, switch it off there.`,
  },
  ops_digest: {
    keys: ["date", "summary"],
    subject: (d) => `Radana today, ${d.date}`,
    text: (d) => `${d.summary}\n\nOpen Ops: https://radana.in/ops`,
  },
  ops_site_submitted: {
    keys: ["clinic"],
    subject: (d) => `${d.clinic}: website changes submitted`,
    text: (d) => `${d.clinic} submitted website changes for review.`,
  },
};

/** Only these fields may be put into an email's data; anything else is refused. */
export function checkEmailData(template: string, data: Data, secret?: Data) {
  const t = TEMPLATES[template];
  if (!t) throw new Error(`Unknown email template ${template}`);
  const extra = Object.keys(data).filter((k) => !t.keys.includes(k));
  if (extra.length) throw new Error(`Email ${template} can't carry: ${extra.join(", ")}`);
  const secretKeys = Object.keys(secret ?? {});
  if (secretKeys.some((k) => k !== "link") || (secretKeys.length && !["studio_reset", "studio_invite"].includes(template))) {
    throw new Error(`Email ${template} can't carry private data`);
  }
  return t;
}

export function render(template: string, data: Data, secret: Data = {}) {
  const t = checkEmailData(template, data, secret);
  return { subject: t.subject(data), text: t.text(data, secret) };
}

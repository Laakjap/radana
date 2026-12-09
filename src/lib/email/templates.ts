// Email wording, shared by every backend. `data` may be stored in the email
// log; `secret` (links, patient details) is only ever put into the email itself.
type T = { subject: (d: Record<string, string>) => string; text: (d: Record<string, string>, s: Record<string, string>) => string };

export const TEMPLATES: Record<string, T> = {
  booking_new: {
    subject: (d) => `New booking request for ${d.clinic}`,
    text: (_d, s) =>
      `A patient asked for an appointment on your website.\n\nName: ${s.name}\nPhone: ${s.phone}\nNeeds: ${s.need}\nPreferred time: ${s.preferredTime}\nMessage: ${s.message}\n\nPlease call them back. You can also see and update this request in Radana Studio.`,
  },
  studio_reset: {
    subject: () => "Your Radana Studio password link",
    text: (_d, s) => `Use this link to choose a new Studio password. It works once and expires in 1 hour:\n\n${s.link}\n\nIf you didn't ask for this, ignore this email; your password stays the same.`,
  },
  ops_onboarding_submitted: {
    subject: (d) => `New clinic to review: ${d.clinic}`,
    text: (d) => `${d.clinic} (${d.clinicId}) submitted onboarding. Review it in Ops.`,
  },
  ops_site_submitted: {
    subject: (d) => `Website changes to review: ${d.clinic}`,
    text: (d) => `${d.clinic} (${d.clinicId}) submitted website changes. Review and publish them in Ops.`,
  },
};

export function render(template: string, data: Record<string, string>, secret: Record<string, string> = {}) {
  const t = TEMPLATES[template];
  if (!t) throw new Error(`Unknown email template ${template}`);
  return { subject: t.subject(data), text: t.text(data, secret) };
}

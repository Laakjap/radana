// Sends email over SMTP (used with the Supabase store). Provider: Zoho ZeptoMail,
// India data centre. Settings (all entered in Vercel, never in code or chat):
//   SMTP_HOST=smtp.zeptomail.in  SMTP_PORT=465  SMTP_USER=emailapikey
//   SMTP_PASS=<ZeptoMail SMTP password / Send Mail token>
//   EMAIL_FROM="Radana <noreply@radana.in>"   (an address on the verified domain)
// SMTP_URL (smtps://user:pass@host:port) still works instead of the four SMTP_ values.
import nodemailer, { type Transporter } from "nodemailer";
import { render } from "./templates";

let transport: Transporter | null = null;

export function smtpSettings(env: Record<string, string | undefined> = process.env) {
  if (env.SMTP_HOST) {
    const port = Number(env.SMTP_PORT || 465);
    return { host: env.SMTP_HOST, port, secure: port === 465, requireTLS: port !== 465, auth: { user: env.SMTP_USER || "", pass: env.SMTP_PASS || "" } };
  }
  return env.SMTP_URL || null;
}

export async function sendSmtp(template: string, to: string, data: Record<string, string>, secret?: Record<string, string>) {
  // Built first, so a template that would carry anything not allowed is refused even when sending is off.
  const { subject, text } = render(template, data, secret);
  const settings = smtpSettings();
  if (!settings) return { status: "skipped" as const, error: "Email sending is not set up (SMTP_HOST)" };
  transport ??= nodemailer.createTransport(settings);
  try {
    await transport.sendMail({ from: process.env.EMAIL_FROM || "Radana <noreply@radana.in>", to, subject, text });
    return { status: "sent" as const, error: null };
  } catch (e) {
    return { status: "failed" as const, error: e instanceof Error ? e.message.slice(0, 300) : "send failed" };
  }
}

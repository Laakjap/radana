// Sends email over SMTP (used with the Supabase backend; AALY sends its own).
// SMTP_URL, e.g. smtps://USER:PASS@email-smtp.ap-south-1.amazonaws.com:465
// EMAIL_FROM, e.g. "Radana <hello@radana.in>"
import nodemailer, { type Transporter } from "nodemailer";
import { render } from "./templates";

let transport: Transporter | null = null;

export async function sendSmtp(template: string, to: string, data: Record<string, string>, secret?: Record<string, string>) {
  const url = process.env.SMTP_URL;
  if (!url) return { status: "skipped" as const, error: "SMTP_URL is not set" };
  transport ??= nodemailer.createTransport(url);
  const { subject, text } = render(template, data, secret);
  try {
    await transport.sendMail({ from: process.env.EMAIL_FROM || "Radana <hello@radana.in>", to, subject, text });
    return { status: "sent" as const, error: null };
  } catch (e) {
    return { status: "failed" as const, error: e instanceof Error ? e.message.slice(0, 300) : "send failed" };
  }
}

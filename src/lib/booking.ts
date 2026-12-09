import { z } from "zod";
import { store } from "@/lib/store";
import { normalizePhone } from "@/lib/phone";
import { sha256 } from "@/lib/auth/crypto";
import { audit, SYSTEM, publicName } from "@/lib/tenants";
import { isLive } from "@/lib/resolve";
import type { Tenant } from "@/lib/types";

export const SITE_LIMIT_PER_HOUR = 5; // per visitor, per clinic site
export const DAY_LIMIT = 20; // per visitor, across all sites

const text = (n: number) => z.string().trim().max(n).catch("");

export const BookingInput = z.object({
  name: z.string().trim().min(1).max(80),
  phone: z.string().max(30),
  need: text(120),
  preferredTime: text(120),
  message: text(500),
  consent: z.literal(true),
  // Anything else the browser sends (a "receivedAt", an id, a status, a clinic) is dropped here (BR-64).
});

export type BookingResult =
  | { ok: true; id: string }
  | { ok: false; status: number; error: string };

function hourKey(d: Date) {
  return d.toISOString().slice(0, 13);
}

/**
 * Store a website booking request for a live clinic site.
 * The received date, status and clinic come from the server, never the request.
 */
export async function takeBooking(t: Tenant | null, raw: unknown, ip: string, now = new Date()): Promise<BookingResult> {
  if (!t || !isLive(t)) return { ok: false, status: 404, error: "This clinic isn't taking requests online right now." };
  if (t.site.published?.bookingMode === "call") return { ok: false, status: 404, error: "Please call the clinic." };

  const parsed = BookingInput.safeParse(raw);
  if (!parsed.success) {
    const consentMissing = parsed.error.issues.some((i) => i.path[0] === "consent");
    return { ok: false, status: 422, error: consentMissing ? "Please tick the consent box." : "Name and mobile number are required." };
  }
  const phone = normalizePhone(parsed.data.phone);
  if (!phone) return { ok: false, status: 422, error: "Please enter a valid 10-digit mobile number." };

  const visitor = sha256(`${process.env.IP_HASH_SALT || "dev-salt"}:${ip}`).slice(0, 32);
  const tooMany = { ok: false as const, status: 429, error: "Too many requests, please call the clinic." };
  if ((await store.hit(`bk:${t.id}:${visitor}:${hourKey(now)}`)) > SITE_LIMIT_PER_HOUR) return tooMany;
  if ((await store.hit(`bk:all:${visitor}:${now.toISOString().slice(0, 10)}`)) > DAY_LIMIT) return tooMany;

  const b = await store.addBooking({
    tenantId: t.id,
    name: parsed.data.name,
    phone,
    need: parsed.data.need,
    preferredTime: parsed.data.preferredTime,
    message: parsed.data.message,
    mode: t.site.published!.bookingMode,
    consent: true,
    source: "website",
    status: "new",
  });
  // No patient details in the activity log (BR-50).
  await audit(t.id, SYSTEM, `New website booking request ${b.id}`);
  // BR-37: email the clinic at once. Patient details go only in secretData,
  // which AALY renders into the email but never stores (BR-50).
  if (t.email) {
    try {
      await store.sendEmail("booking_new", t.email, { clinic: publicName(t), requestId: b.id }, {
        name: b.name, phone: b.phone, need: b.need || "-", preferredTime: b.preferredTime || "-", message: b.message || "-",
      });
    } catch (e) {
      console.error("booking email failed", e); // the request is saved; the clinic also sees it in Studio
    }
  }
  return { ok: true, id: b.id };
}

// BR-38: new → contacted → booked → closed, and new → closed.
const NEXT: Record<string, string[]> = { new: ["contacted", "closed"], contacted: ["booked", "closed"], booked: ["closed"], closed: [] };
export const canMoveBooking = (from: string, to: string) => from === to || (NEXT[from] ?? []).includes(to);

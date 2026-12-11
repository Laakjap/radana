// Clinic photo uploads (logo, main photo, doctors, gallery).
// Files go to Vercel Blob as public images; the site stores only the https link.
// Only real JPG, PNG or WebP files are accepted, checked by their first bytes,
// never by the name or the browser's claimed type. SVG is refused (it can carry script).
import { put } from "@vercel/blob";
import { randomUUID } from "crypto";
import { store } from "./store";
import { HttpError } from "./auth/errors";

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // Vercel functions accept ~4.5 MB per request
export const UPLOADS_PER_CLINIC_PER_DAY = 60;

const EXT = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as const;
export type ImageType = keyof typeof EXT;

export function sniffImage(b: Uint8Array): ImageType | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return "image/png";
  if (b.length >= 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return "image/webp";
  return null;
}

export type Uploader = (path: string, data: Uint8Array, contentType: ImageType) => Promise<string>;

let uploaderOverride: Uploader | null = null;
/** Tests swap in a fake so nothing is sent to Vercel. */
export function setUploader(u: Uploader | null) {
  uploaderOverride = u;
}

/** Vercel names the key BLOB_READ_WRITE_TOKEN, or <PREFIX>_READ_WRITE_TOKEN if a prefix was chosen when connecting the store. */
export function uploadsOn(env: Record<string, string | undefined> = process.env): boolean {
  return !!blobToken(env) || !!env.BLOB_STORE_ID?.trim();
}

export function blobToken(env: Record<string, string | undefined> = process.env): string | undefined {
  const direct = env.BLOB_READ_WRITE_TOKEN?.trim();
  if (direct) return direct;
  for (const [k, v] of Object.entries(env)) {
    if (k.endsWith("_READ_WRITE_TOKEN") && v?.trim().startsWith("vercel_blob_rw_")) return v.trim();
  }
  return undefined;
}

const blobUploader: Uploader = async (path, data, contentType) => {
  const token = blobToken();
  // Newer Vercel Blob stores connect with OIDC: no token, just BLOB_STORE_ID; the library signs in by itself.
  if (!token && !process.env.BLOB_STORE_ID?.trim()) throw new HttpError(503, "Photo uploads aren't switched on yet. Paste an image link for now.");
  try {
    const r = await put(path, Buffer.from(data), { access: "public", contentType, addRandomSuffix: false, ...(token ? { token } : {}) });
    return r.url;
  } catch (e) {
    console.error("Blob upload failed", e);
    const msg = e instanceof Error ? e.message : "";
    throw new HttpError(502, /private|access/i.test(msg) ? "Photo storage is set to Private. Make the Blob store Public in Vercel." : "Photo storage didn't accept the upload. Try again in a minute.");
  }
};

export async function uploadClinicImage(tenantId: string, file: unknown, now = new Date()): Promise<string> {
  if (!(file instanceof Blob) || file.size === 0) throw new HttpError(422, "Choose a photo to upload.");
  if (file.size > MAX_UPLOAD_BYTES) throw new HttpError(413, "That photo is over 4 MB. Please use a smaller one.");
  const data = new Uint8Array(await file.arrayBuffer());
  const type = sniffImage(data);
  if (!type) throw new HttpError(415, "Use a JPG, PNG or WebP photo.");
  const used = await store.hit(`upl:${tenantId}:${now.toISOString().slice(0, 10)}`);
  if (used > UPLOADS_PER_CLINIC_PER_DAY) throw new HttpError(429, "That's the upload limit for today. Try again tomorrow.");
  const path = `clinics/${tenantId}/${randomUUID()}.${EXT[type]}`;
  return (uploaderOverride ?? blobUploader)(path, data, type);
}

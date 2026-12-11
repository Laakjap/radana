// Photo uploads: only real JPG/PNG/WebP, size and daily limits, stored under the
// uploading clinic's own folder, and nothing sent to Vercel during tests.
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { freshStore, approvedClinic } from "./helpers";
import { uploadClinicImage, setUploader, sniffImage, blobToken, uploadsOn, MAX_UPLOAD_BYTES, UPLOADS_PER_CLINIC_PER_DAY } from "@/lib/media";
import { HttpError } from "@/lib/auth/errors";

freshStore();

const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d]);
const WEBP = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50]);
const SVG = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
const file = (bytes: Uint8Array, type = "image/jpeg") => new File([bytes as unknown as BlobPart], "x", { type });

async function status(p: Promise<unknown>) {
  try {
    await p;
    return 200;
  } catch (e) {
    if (e instanceof HttpError) return e.status;
    throw e;
  }
}

let sent: { path: string; type: string }[] = [];
beforeEach(() => {
  sent = [];
  setUploader(async (path, _d, type) => {
    sent.push({ path, type });
    return `https://blob.example/${path}`;
  });
});
afterEach(() => setUploader(null));

describe("photo uploads", () => {
  it("recognises JPG, PNG and WebP by their bytes, and nothing else", () => {
    expect(sniffImage(JPG)).toBe("image/jpeg");
    expect(sniffImage(PNG)).toBe("image/png");
    expect(sniffImage(WEBP)).toBe("image/webp");
    expect(sniffImage(SVG)).toBeNull();
    expect(sniffImage(new Uint8Array([0x47, 0x49, 0x46, 0x38]))).toBeNull(); // GIF
  });

  it("stores a photo under the clinic's own folder and returns an https link", async () => {
    const a = await approvedClinic("Alpha Dental");
    const url = await uploadClinicImage(a.tenant.id, file(PNG, "image/png"));
    expect(url).toMatch(/^https:\/\//);
    expect(sent[0].path).toMatch(new RegExp(`^clinics/${a.tenant.id}/[0-9a-f-]{36}\\.png$`));
    expect(sent[0].type).toBe("image/png");
  });

  it("goes by the file's bytes, not the type the browser claims", async () => {
    const a = await approvedClinic("Alpha Dental");
    expect(await status(uploadClinicImage(a.tenant.id, file(SVG, "image/jpeg")))).toBe(415);
    await uploadClinicImage(a.tenant.id, file(JPG, "image/png"));
    expect(sent.at(-1)!.type).toBe("image/jpeg");
  });

  it("refuses empty, missing and oversized files", async () => {
    const a = await approvedClinic("Alpha Dental");
    expect(await status(uploadClinicImage(a.tenant.id, null))).toBe(422);
    expect(await status(uploadClinicImage(a.tenant.id, "not a file"))).toBe(422);
    expect(await status(uploadClinicImage(a.tenant.id, file(new Uint8Array())))).toBe(422);
    const big = new Uint8Array(MAX_UPLOAD_BYTES + 1);
    big.set(JPG);
    expect(await status(uploadClinicImage(a.tenant.id, file(big)))).toBe(413);
    expect(sent).toHaveLength(0);
  });

  it("caps uploads per clinic per day, without affecting other clinics", async () => {
    const a = await approvedClinic("Alpha Dental");
    const b = await approvedClinic("Bravo Dental");
    const day = new Date("2027-01-05T10:00:00Z");
    for (let i = 0; i < UPLOADS_PER_CLINIC_PER_DAY; i++) await uploadClinicImage(a.tenant.id, file(JPG), day);
    expect(await status(uploadClinicImage(a.tenant.id, file(JPG), day))).toBe(429);
    expect(await status(uploadClinicImage(b.tenant.id, file(JPG), day))).toBe(200);
    expect(await status(uploadClinicImage(a.tenant.id, file(JPG), new Date("2027-01-06T10:00:00Z")))).toBe(200);
  });

  it("says uploads are off when the storage key isn't set", async () => {
    setUploader(null);
    // Hide every way the storage could be reached (Vercel's build has BLOB_STORE_ID set).
    const saved = Object.entries(process.env).filter(([k]) => k === "BLOB_STORE_ID" || k.endsWith("_READ_WRITE_TOKEN"));
    for (const [k] of saved) delete process.env[k];
    try {
      const a = await approvedClinic("Alpha Dental");
      expect(await status(uploadClinicImage(a.tenant.id, file(JPG)))).toBe(503);
    } finally {
      for (const [k, v] of saved) process.env[k] = v;
    }
  });

  it("finds the storage key whatever prefix Vercel gave it", () => {
    expect(blobToken({ BLOB_READ_WRITE_TOKEN: " vercel_blob_rw_abc " })).toBe("vercel_blob_rw_abc");
    expect(blobToken({ PHOTOS_READ_WRITE_TOKEN: "vercel_blob_rw_xyz" })).toBe("vercel_blob_rw_xyz");
    expect(blobToken({ OTHER_READ_WRITE_TOKEN: "not-a-blob-key" })).toBeUndefined();
    expect(blobToken({})).toBeUndefined();
  });

  it("treats an OIDC-connected store (BLOB_STORE_ID, no token) as switched on", () => {
    expect(uploadsOn({ BLOB_STORE_ID: "store_abc" })).toBe(true);
    expect(uploadsOn({})).toBe(false);
  });
});

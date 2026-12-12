"use client";
// Small fetch helper for clinic screens: JSON in, { error } out.
export async function call(url: string, method: string, body?: unknown): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; error: string }> {
  try {
    const res = await fetch(url, { method, headers: body === undefined ? undefined : { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: (data as { error?: string }).error || "Something went wrong. Try again." };
    return { ok: true, data };
  } catch {
    return { ok: false, error: "No connection. Check the internet and try again." };
  }
}

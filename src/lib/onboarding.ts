import { store } from "@/lib/store";
import { sha256 } from "@/lib/auth/crypto";
import type { Tenant } from "@/lib/types";

/** The onboarding link carries a random key; only its hash is stored. Ids are never used in URLs. */
export async function tenantFromOnboardingKey(key: string): Promise<Tenant | null> {
  if (!key || key.length < 20 || key.length > 100) return null;
  const t = await store.getTenantByOnboardingKeyHash(sha256(key));
  // The link stops working once the clinic is approved or rejected; Studio takes over.
  if (!t || !["draft", "changes_requested", "pending_review"].includes(t.status)) return null;
  return t;
}

export const ONBOARDING_STARTS_PER_DAY = 10; // per visitor

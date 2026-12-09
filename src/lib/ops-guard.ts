import { cookies } from "next/headers";
import { OPS_COOKIE, verifyOpsSession } from "./auth";

// Defence in depth: middleware already blocks /ops and /api/ops, but every
// Ops server action and route checks the session again.
export async function requireOps() {
  const ok = await verifyOpsSession(cookies().get(OPS_COOKIE)?.value);
  if (!ok) throw new Error("Not signed in to Ops");
}

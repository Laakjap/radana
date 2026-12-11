import { redirect } from "next/navigation";
import { clinicPage } from "@/lib/auth/page-scope";
import { homeFor } from "@/lib/clinic/access";
import StudioMessage from "@/components/studio/Message";

export const dynamic = "force-dynamic";

// After sign-in or choosing a clinic: each role lands on its own screen.
export default async function StudioHomeRedirect() {
  const { ctx, error } = await clinicPage();
  if (!ctx) return <StudioMessage title="Not available">{error} <p className="mt-4"><a href="/studio/choose">Choose another clinic</a></p></StudioMessage>;
  redirect(homeFor(ctx));
}

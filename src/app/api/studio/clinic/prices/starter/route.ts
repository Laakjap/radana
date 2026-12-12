import { NextResponse } from "next/server";
import { clinicRoute } from "@/lib/auth/route";
import * as settings from "@/lib/clinic/settings";

// Adds common dental treatments at ₹0 for the owner to price.
export const POST = clinicRoute(async (ctx) => {
  return NextResponse.json({ ok: true, added: await settings.addStarterList(ctx) });
});

// Wraps Studio API routes: runs withClinic() first and turns errors into safe JSON.
import { NextResponse } from "next/server";
import { withClinic, type ClinicContext } from "./clinic-scope";
import { HttpError } from "./errors";
import { reportError } from "../alerts";

/** where: a label for the Ops error list; false when the caller already reported it. */
export function errorResponse(e: unknown, where: string | false = "API") {
  if (e instanceof HttpError) return NextResponse.json({ error: e.message }, { status: e.status });
  console.error(e);
  if (where !== false) void reportError(where, e);
  return NextResponse.json({ error: "Something went wrong." }, { status: 500 });
}

export function clinicRoute<P>(handler: (ctx: ClinicContext, req: Request, params: P) => Promise<Response>) {
  return async (req: Request, { params }: { params: P }) => {
    try {
      const ctx = await withClinic();
      return await handler(ctx, req, params);
    } catch (e) {
      // Awaited here so the alert is saved before the serverless function stops.
      if (!(e instanceof HttpError)) await reportError(new URL(req.url).pathname.replace(/\/(?:[a-z]{2,4}_)?[A-Za-z0-9_-]{12,}(?=\/|$)/g, "/:id"), e);
      return errorResponse(e, false);
    }
  };
}

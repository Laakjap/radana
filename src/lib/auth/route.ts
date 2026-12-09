// Wraps Studio API routes: runs withClinic() first and turns errors into safe JSON.
import { NextResponse } from "next/server";
import { withClinic, type ClinicContext } from "./clinic-scope";
import { HttpError } from "./errors";

export function errorResponse(e: unknown) {
  if (e instanceof HttpError) return NextResponse.json({ error: e.message }, { status: e.status });
  console.error(e);
  return NextResponse.json({ error: "Something went wrong." }, { status: 500 });
}

export function clinicRoute<P>(handler: (ctx: ClinicContext, req: Request, params: P) => Promise<Response>) {
  return async (req: Request, { params }: { params: P }) => {
    try {
      const ctx = await withClinic();
      return await handler(ctx, req, params);
    } catch (e) {
      return errorResponse(e);
    }
  };
}

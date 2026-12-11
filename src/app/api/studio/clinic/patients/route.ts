import { NextResponse } from "next/server";
import { clinicRoute } from "@/lib/auth/route";
import * as patients from "@/lib/clinic/patients";
import { ageOf, genderShort } from "@/lib/clinic/patients";

export const GET = clinicRoute(async (ctx, req) => {
  const q = new URL(req.url).searchParams.get("q") ?? "";
  const list = await patients.searchPatients(ctx, q);
  return NextResponse.json({ patients: list.map((p) => ({ id: p.id, code: p.code, name: p.name, phone: p.phone, age: ageOf(p), gender: genderShort(p.gender) })) });
});

export const POST = clinicRoute(async (ctx, req) => {
  const p = await patients.createPatient(ctx, await req.json().catch(() => ({})));
  return NextResponse.json({ ok: true, id: p.id });
});

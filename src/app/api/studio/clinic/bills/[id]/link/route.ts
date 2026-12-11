import { NextResponse } from "next/server";
import { clinicRoute } from "@/lib/auth/route";
import { store } from "@/lib/store";
import * as billing from "@/lib/clinic/billing";

// A fresh receipt link (the previous one stops working) and the WhatsApp message carrying it.
export const POST = clinicRoute<{ id: string }>(async (ctx, _req, params) => {
  const url = await billing.newReceiptLink(ctx, params.id);
  const { invoice, patient } = await billing.billView(ctx, params.id);
  const upcoming = (await store.clinic.listPatientAppointments(patient.id)).filter((a) => a.status === "booked" && Date.parse(a.start) > Date.now()).sort((a, b) => Date.parse(a.start) - Date.parse(b.start))[0] ?? null;
  const text = billing.receiptMessage(ctx.tenant, patient.name, invoice, url, upcoming);
  return NextResponse.json({ ok: true, url, whatsapp: patient.phone ? billing.whatsappLink(patient.phone, text) : null, text });
});

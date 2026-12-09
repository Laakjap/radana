import { redirect } from "next/navigation";
import OpsShell from "@/components/ops/Shell";
import { requireOps } from "@/lib/auth/ops";
import { findPatient, AdminError } from "@/lib/admin";
import { erasePatient } from "../actions";

export const dynamic = "force-dynamic";

async function search(f: FormData) {
  "use server";
  await requireOps();
  redirect(`/ops/patients?phone=${encodeURIComponent(String(f.get("phone") ?? "").slice(0, 30))}`);
}

// BR-65: find and erase every booking request from one patient phone number, across all clinics.
export default async function Patients({ searchParams }: { searchParams: { phone?: string; done?: string; error?: string } }) {
  await requireOps();
  let result: Awaited<ReturnType<typeof findPatient>> | null = null;
  let error = searchParams.error || "";
  if (searchParams.phone) {
    try {
      result = await findPatient(searchParams.phone);
    } catch (e) {
      if (e instanceof AdminError) error = e.message;
      else throw e;
    }
  }
  return (
    <OpsShell active="/ops/patients">
      <div className="flex max-w-3xl flex-col gap-6">
        <div>
          <h1 className="font-serif text-3xl">Find a patient</h1>
          <p className="text-sm text-muted">
            For a patient who asks to be forgotten. Finds their booking requests at every clinic. &quot;98450 12345&quot;, &quot;+91 9845012345&quot; and
            &quot;09845012345&quot; are the same number.
          </p>
        </div>
        {error && <p role="alert" className="rounded-xl bg-danger-tint p-3 text-sm text-danger-text">{error}</p>}
        {searchParams.done && <p className="rounded-xl bg-navy-tint p-3 text-sm text-navy-deep">Erased {searchParams.done} booking request(s).</p>}
        <form action={search} className="flex items-end gap-3">
          <div className="flex-1"><label className="label" htmlFor="ph">Patient mobile number</label><input id="ph" name="phone" defaultValue={searchParams.phone} className="field" /></div>
          <button className="btn-primary">Find</button>
        </form>
        {result && (
          <div className="card p-5">
            <p className="mb-3 text-sm">{result.bookings.length} request(s) from {result.phone}</p>
            <ul className="divide-y divide-line-soft text-sm">
              {result.bookings.map((b) => (
                <li key={b.id} className="flex justify-between gap-3 py-2"><span>{b.clinicName} · {b.name}</span><span className="text-muted">{new Date(b.receivedAt).toLocaleDateString("en-IN")}</span></li>
              ))}
            </ul>
            {result.bookings.length > 0 && (
              <form action={erasePatient} className="mt-4">
                <input type="hidden" name="phone" value={result.phone} />
                <button className="btn-danger">Erase all {result.bookings.length} now</button>
              </form>
            )}
          </div>
        )}
      </div>
    </OpsShell>
  );
}

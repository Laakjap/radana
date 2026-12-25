import OpsShell from "@/components/ops/Shell";
import { requireOps } from "@/lib/auth/ops";
import { listLeads } from "@/lib/chat";
import LeadDone from "./LeadDone";

export const dynamic = "force-dynamic";

// Clinics that asked for a call (website chat) or a demo (radana.in/book-demo).
export default async function Leads() {
  await requireOps();
  const leads = await listLeads();
  return (
    <OpsShell active="/ops/leads">
      <div className="flex flex-col gap-5">
        <h1 className="font-serif text-3xl">Leads from radana.in</h1>
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead><tr className="border-b border-line-soft text-left text-xs font-bold text-muted"><th className="p-4">WHEN</th><th className="p-4">CLINIC</th><th className="p-4">MOBILE</th><th className="p-4">NOTE</th><th className="p-4"></th></tr></thead>
            <tbody>
              {leads.length === 0 && <tr><td colSpan={5} className="p-6 text-muted">No leads yet.</td></tr>}
              {leads.map((l) => (
                <tr key={l.at} className={`border-b border-paper ${l.done ? "text-muted" : ""}`}>
                  <td className="p-4">{new Date(l.at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })}</td>
                  <td className="p-4 font-semibold">{l.clinic}</td>
                  <td className="p-4"><a href={`tel:${l.phone}`}>{l.phone.replace("+91", "")}</a> · <a href={`https://wa.me/${l.phone.replace(/\D/g, "")}`} target="_blank" rel="noopener">WhatsApp</a></td>
                  <td className="p-4">{l.note}</td>
                  <td className="p-4"><LeadDone at={l.at} done={l.done} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </OpsShell>
  );
}

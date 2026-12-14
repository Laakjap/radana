"use client";
// Owner settings: the team (each person their own login), chairs, and the treatment price list.
import { useState } from "react";
import { useRouter } from "next/navigation";
import { call } from "./api";

type Person = { loginId: string; name: string; email: string; role: string; ready: boolean; lastSignInAt: string | null; you: boolean };
type Chair = { id: string; name: string; active: boolean };
type Price = { id: string; name: string; category: string; rupees: string; taxPct: number; active: boolean };
const ROLES: [string, string, string][] = [
  ["reception", "Reception", "Calendar, patients, requests, billing. No clinical notes."],
  ["doctor", "Doctor", "Their patients, visit notes and treatment."],
  ["owner", "Owner", "Everything, including team, prices and money."],
  ["staff", "Website only", "Edits the clinic website. No patients."],
];

export default function SettingsClient({ people, chairs, chairLimit, prices }: { people: Person[]; chairs: Chair[]; chairLimit: number | null; prices: Price[] }) {
  const router = useRouter();
  const [err, setErr] = useState("");
  const [note, setNote] = useState<{ text: string; link?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  async function run(url: string, method: string, body?: unknown, done?: (d: Record<string, unknown>) => void) {
    setBusy(true); setErr(""); setNote(null);
    const r = await call(url, method, body);
    setBusy(false);
    if (!r.ok) { setErr(r.error); return false; }
    done?.(r.data);
    router.refresh();
    return true;
  }
  const [inv, setInv] = useState({ name: "", email: "", role: "reception" });
  const [chairName, setChairName] = useState("");
  const [np, setNp] = useState({ name: "", category: "", price: "", taxPct: "0" });
  const [editing, setEditing] = useState<string | null>(null);
  const [ep, setEp] = useState({ name: "", category: "", price: "", taxPct: "0" });
  const activeChairs = chairs.filter((c) => c.active).length;

  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-serif text-3xl">Team and settings</h1>
      {err && <p role="alert" className="rounded-xl bg-danger-tint p-3 text-sm text-danger-text">{err}</p>}
      {note && (
        <div className="rounded-xl bg-navy-tint p-3 text-sm text-navy-deep">
          {note.text}
          {note.link && <span className="mt-2 flex flex-wrap gap-2">
            <button className="btn-ghost px-3 py-1.5" onClick={() => navigator.clipboard?.writeText(note.link!)}>Copy link</button>
            <a className="btn-ghost px-3 py-1.5" target="_blank" rel="noopener" href={`https://wa.me/?text=${encodeURIComponent(`Your Radana login: set your password here (works once, 7 days): ${note.link}`)}`}>Send on WhatsApp</a>
          </span>}
        </div>
      )}

      <section id="team" className="card flex scroll-mt-6 flex-col gap-4 p-5">
        <h2 className="text-lg font-semibold">Team</h2>
        <p className="text-sm text-body">Everyone gets their own login. Never share a password: each person&apos;s actions are recorded under their name.</p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[620px] text-left text-sm">
            <thead className="text-xs text-muted"><tr><th className="py-2">Person</th><th className="py-2">Role</th><th className="py-2">Status</th><th className="py-2"></th></tr></thead>
            <tbody>
              {people.map((p) => (
                <tr key={p.loginId} className="border-t border-line-soft">
                  <td className="py-2.5"><strong>{p.name || p.email}</strong>{p.you && <span className="text-muted"> (you)</span>}<br /><span className="text-xs text-muted">{p.email}</span></td>
                  <td className="py-2.5">
                    <label className="sr-only" htmlFor={`r-${p.loginId}`}>Role</label>
                    <select id={`r-${p.loginId}`} className="field py-1.5" value={p.role} disabled={busy || p.you} onChange={(e) => run(`/api/studio/clinic/staff/${p.loginId}`, "PATCH", { role: e.target.value })}>
                      {ROLES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                    </select>
                  </td>
                  <td className="py-2.5 text-xs">{p.ready ? (p.lastSignInAt ? `Last in ${new Date(p.lastSignInAt).toLocaleDateString("en-IN")}` : "Password set") : <span className="font-semibold text-gold-text">Hasn&apos;t set a password</span>}</td>
                  <td className="py-2.5 text-right">
                    {!p.ready && <button className="mr-3 text-xs underline" disabled={busy} onClick={() => run(`/api/studio/clinic/staff/${p.loginId}`, "PATCH", { resend: true }, (d) => setNote({ text: `New setup link emailed to ${p.email}. Earlier links stopped working.`, link: String(d.link) }))}>New link</button>}
                    <button className="mr-3 text-xs underline" disabled={busy} onClick={() => { const n = prompt("Name", p.name || ""); if (n && n.trim()) run(`/api/studio/clinic/staff/${p.loginId}`, "PATCH", { name: n.trim() }); }}>{p.name ? "Rename" : "Add name"}</button>
                    {!p.you && <button className="text-xs text-danger-text underline" disabled={busy} onClick={() => confirm(`Remove ${p.name || p.email}? They lose access at once.`) && run(`/api/studio/clinic/staff/${p.loginId}`, "DELETE")}>Remove</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <form className="grid gap-3 border-t border-line-soft pt-4 sm:grid-cols-4" onSubmit={async (e) => { e.preventDefault(); if (await run("/api/studio/clinic/staff", "POST", inv, (d) => setNote({ text: `Added ${inv.name}. We emailed them a link to set their password.`, link: d.link ? String(d.link) : undefined }))) setInv({ name: "", email: "", role: inv.role }); }}>
          <label className="flex flex-col"><span className="label">Name</span><input required className="field" value={inv.name} onChange={(e) => setInv({ ...inv, name: e.target.value })} /></label>
          <label className="flex flex-col"><span className="label">Email</span><input required type="email" className="field" value={inv.email} onChange={(e) => setInv({ ...inv, email: e.target.value })} /></label>
          <label className="flex flex-col"><span className="label">Role</span><select className="field" value={inv.role} onChange={(e) => setInv({ ...inv, role: e.target.value })}>{ROLES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
          <button className="btn-primary self-end" disabled={busy}>Add person</button>
          <p className="text-xs text-muted sm:col-span-4">{ROLES.find((r) => r[0] === inv.role)?.[2]}</p>
        </form>
      </section>

      <section id="chairs" className="card flex scroll-mt-6 flex-col gap-4 p-5">
        <h2 className="text-lg font-semibold">Chairs <span className="text-sm font-normal text-muted">{activeChairs}{chairLimit ? ` of ${chairLimit}` : ""} in use</span></h2>
        <ul className="flex flex-col">
          {chairs.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-line-soft py-2 text-sm">
              <span className={c.active ? "" : "text-muted line-through"}>{c.name}</span>
              <span className="flex gap-3">
                <button className="text-xs underline" disabled={busy} onClick={() => { const n = prompt("New name", c.name); if (n) run(`/api/studio/clinic/chairs/${c.id}`, "PATCH", { name: n }); }}>Rename</button>
                <button className="text-xs underline" disabled={busy} onClick={() => run(`/api/studio/clinic/chairs/${c.id}`, "PATCH", { active: !c.active })}>{c.active ? "Stop using" : "Use again"}</button>
              </span>
            </li>
          ))}
          {chairs.length === 0 && <li className="text-sm text-body">No chairs yet. Add each dental chair, so the calendar shows one column per chair.</li>}
        </ul>
        <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); if (await run("/api/studio/clinic/chairs", "POST", { name: chairName })) setChairName(""); }}>
          <label className="sr-only" htmlFor="chair">Chair name</label>
          <input id="chair" className="field max-w-xs" placeholder={`Chair ${chairs.length + 1}`} value={chairName} onChange={(e) => setChairName(e.target.value)} />
          <button className="btn-ghost" disabled={busy || !chairName.trim()}>Add chair</button>
        </form>
      </section>

      <section id="prices" className="card flex scroll-mt-6 flex-col gap-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">Price list</h2>
          <button className="btn-ghost" disabled={busy} onClick={() => run("/api/studio/clinic/prices/starter", "POST", {}, (d) => setNote({ text: d.added ? `Added ${d.added} common treatments at ₹0. Set your prices below.` : "You already have all the common treatments." }))}>Add common treatments</button>
        </div>
        <p className="text-sm text-body">Doctors pick from this list when they record treatment, and reception bills from it. Most dental treatment carries no GST; set tax only where your accountant says so (for example cosmetic work).</p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[620px] text-left text-sm">
            <thead className="text-xs text-muted"><tr><th className="py-2">Treatment</th><th className="py-2">Category</th><th className="py-2 text-right">Price</th><th className="py-2 text-right">Tax</th><th className="py-2"></th></tr></thead>
            <tbody>
              {prices.map((p) => editing === p.id ? (
                <tr key={p.id} className="border-t border-line-soft">
                  <td className="py-2 pr-2"><input aria-label="Treatment" className="field py-1.5" value={ep.name} onChange={(e) => setEp({ ...ep, name: e.target.value })} /></td>
                  <td className="py-2 pr-2"><input aria-label="Category" className="field py-1.5" value={ep.category} onChange={(e) => setEp({ ...ep, category: e.target.value })} /></td>
                  <td className="py-2 pr-2"><input aria-label="Price in rupees" className="field py-1.5 text-right" inputMode="decimal" value={ep.price} onChange={(e) => setEp({ ...ep, price: e.target.value })} /></td>
                  <td className="py-2 pr-2"><input aria-label="Tax percent" className="field w-20 py-1.5 text-right" inputMode="decimal" value={ep.taxPct} onChange={(e) => setEp({ ...ep, taxPct: e.target.value })} /></td>
                  <td className="py-2 text-right"><button className="btn-primary px-3 py-1.5" disabled={busy} onClick={async () => { if (await run(`/api/studio/clinic/prices/${p.id}`, "PATCH", ep)) setEditing(null); }}>Save</button> <button className="text-xs underline" onClick={() => setEditing(null)}>Cancel</button></td>
                </tr>
              ) : (
                <tr key={p.id} className={`border-t border-line-soft ${p.active ? "" : "text-muted line-through"}`}>
                  <td className="py-2.5">{p.name}</td>
                  <td className="py-2.5 text-body">{p.category}</td>
                  <td className={`py-2.5 text-right tabular-nums ${p.rupees === "₹0" && p.active ? "font-semibold text-gold-text" : ""}`}>{p.rupees === "₹0" && p.active ? "Set price" : p.rupees}</td>
                  <td className="py-2.5 text-right">{p.taxPct ? `${p.taxPct}%` : "—"}</td>
                  <td className="py-2.5 text-right">
                    <button className="mr-3 text-xs underline" onClick={() => { setEditing(p.id); setEp({ name: p.name, category: p.category, price: p.rupees.replace(/[₹,]/g, ""), taxPct: String(p.taxPct) }); }}>Edit</button>
                    <button className="text-xs underline" disabled={busy} onClick={() => run(`/api/studio/clinic/prices/${p.id}`, "PATCH", { active: !p.active })}>{p.active ? "Hide" : "Show"}</button>
                  </td>
                </tr>
              ))}
              {prices.length === 0 && <tr><td colSpan={5} className="py-3 text-body">No treatments yet. Add your own, or start from the common list.</td></tr>}
            </tbody>
          </table>
        </div>
        <form className="grid gap-3 border-t border-line-soft pt-4 sm:grid-cols-5" onSubmit={async (e) => { e.preventDefault(); if (await run("/api/studio/clinic/prices", "POST", np)) setNp({ name: "", category: np.category, price: "", taxPct: "0" }); }}>
          <label className="flex flex-col sm:col-span-2"><span className="label">Treatment</span><input required className="field" value={np.name} onChange={(e) => setNp({ ...np, name: e.target.value })} /></label>
          <label className="flex flex-col"><span className="label">Category</span><input className="field" value={np.category} onChange={(e) => setNp({ ...np, category: e.target.value })} /></label>
          <label className="flex flex-col"><span className="label">Price (₹)</span><input required className="field" inputMode="decimal" value={np.price} onChange={(e) => setNp({ ...np, price: e.target.value })} /></label>
          <button className="btn-primary self-end" disabled={busy}>Add</button>
        </form>
      </section>
    </div>
  );
}

"use client";
// Make a bill (from the doctor's handoff or at the desk), then take payment and send the receipt.
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { call } from "./api";

type Price = { id: string; name: string; category: string; paise: number; taxPct: number };
type Line = { priceItemId: string; name: string; qty: number; price: string; taxPct: number; tooth: string };
const rupees = (p: number) => `₹${(p / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const toPaise = (s: string) => { const n = Number(String(s).replace(/[₹,\s]/g, "")); return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : NaN; };

export function NewBill({ patient, visitId, prices, initial, canEditPrices = false }: { patient: { id: string; name: string; code: string }; visitId: string | null; prices: Price[]; initial: Line[]; canEditPrices?: boolean }) {
  const router = useRouter();
  const [lines, setLines] = useState<Line[]>(initial);
  const [discount, setDiscount] = useState("");
  const [pick, setPick] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const t = useMemo(() => {
    const sub = lines.reduce((s, l) => s + (toPaise(l.price) || 0) * l.qty, 0);
    const d = Math.min(toPaise(discount || "0") || 0, sub);
    const share = sub ? (sub - d) / sub : 0;
    const tax = lines.reduce((s, l) => s + Math.round((toPaise(l.price) || 0) * l.qty * share * (l.taxPct / 100)), 0);
    return { sub, d, tax, total: sub - d + tax };
  }, [lines, discount]);
  const upd = (i: number, p: Partial<Line>) => setLines(lines.map((l, j) => (j === i ? { ...l, ...p } : l)));

  async function make() {
    setBusy(true); setErr("");
    const r = await call("/api/studio/clinic/bills", "POST", {
      patientId: patient.id, visitId, discount,
      lines: lines.map((l) => ({ priceItemId: l.priceItemId, name: l.priceItemId ? undefined : l.name, qty: l.qty, price: l.price, tooth: l.tooth })),
    });
    setBusy(false);
    if (!r.ok) return setErr(r.error);
    router.push(`/studio/bill/${r.data.id}?new=1`);
  }

  return (
    <section className="card flex max-w-3xl flex-col gap-4 p-5">
      <h1 className="font-serif text-3xl">Bill · {patient.name} <span className="text-lg text-muted">{patient.code}</span></h1>
      {visitId && <p className="text-sm text-body">From the doctor&apos;s visit. Change prices or add items if needed.</p>}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] text-left text-sm">
          <thead className="text-xs text-muted"><tr><th className="py-2">Item</th><th className="py-2">Tooth</th><th className="py-2">Qty</th><th className="py-2 text-right">Price (₹)</th><th></th></tr></thead>
          <tbody>
            {lines.map((l, i) => (
              <tr key={i} className="border-t border-line-soft">
                <td className="py-2">{l.priceItemId ? <>{l.name}{l.taxPct ? <span className="text-xs text-muted"> · {l.taxPct}% GST</span> : null}</> : <input aria-label="Item name" placeholder="What was done" className="field py-1.5" maxLength={60} value={l.name} onChange={(e) => upd(i, { name: e.target.value })} />}</td>
                <td className="py-2"><input aria-label={`Tooth for ${l.name}`} className="field w-16 py-1.5" value={l.tooth} onChange={(e) => upd(i, { tooth: e.target.value.replace(/\D/g, "").slice(0, 2) })} /></td>
                <td className="py-2"><input aria-label={`Quantity of ${l.name}`} className="field w-16 py-1.5" inputMode="numeric" value={l.qty} onChange={(e) => upd(i, { qty: Math.max(1, Math.min(32, Number(e.target.value.replace(/\D/g, "")) || 1)) })} /></td>
                <td className="py-2 text-right"><input aria-label={`Price of ${l.name}`} className="field w-28 py-1.5 text-right" inputMode="decimal" value={l.price} onChange={(e) => upd(i, { price: e.target.value })} /></td>
                <td className="py-2 text-right"><button aria-label={`Remove ${l.name}`} className="text-muted" onClick={() => setLines(lines.filter((_, j) => j !== i))}>✕</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex gap-2">
        <label className="sr-only" htmlFor="add">Add item</label>
        <select id="add" className="field max-w-md" value={pick} onChange={(e) => setPick(e.target.value)}>
          <option value="">{prices.length ? "Add an item from the price list…" : "Add an item…"}</option>
          {prices.map((p) => <option key={p.id} value={p.id}>{p.name} · {rupees(p.paise)}</option>)}
          <option value="__other">Something else (type its name and price)</option>
        </select>
        <button className="btn-ghost" disabled={!pick} onClick={() => {
          if (pick === "__other") setLines([...lines, { priceItemId: "", name: "", qty: 1, price: "", taxPct: 0, tooth: "" }]);
          else { const p = prices.find((x) => x.id === pick)!; setLines([...lines, { priceItemId: p.id, name: p.name, qty: 1, price: String(p.paise / 100), taxPct: p.taxPct, tooth: "" }]); }
          setPick("");
        }}>Add</button>
      </div>
      {!prices.length && (
        <p className="rounded-xl bg-gold-tint p-3 text-sm text-gold-text">
          The clinic&apos;s price list is empty, so every item has to be typed.{" "}
          {canEditPrices ? <a href="/studio/settings#prices" className="font-semibold">Set up the price list</a> : "Ask the owner to set up the price list in Team and settings."}
        </p>
      )}
      <div className="ml-auto flex w-full max-w-xs flex-col gap-1.5 text-sm">
        <div className="flex justify-between"><span>Subtotal</span><span className="tabular-nums">{rupees(t.sub)}</span></div>
        <label className="flex items-center justify-between gap-2"><span>Discount (₹)</span><input className="field w-28 py-1.5 text-right" inputMode="decimal" value={discount} onChange={(e) => setDiscount(e.target.value)} /></label>
        {t.tax > 0 && <div className="flex justify-between"><span>GST</span><span className="tabular-nums">{rupees(t.tax)}</span></div>}
        <div className="flex justify-between border-t border-line pt-2 text-lg font-semibold"><span>Total</span><span className="tabular-nums">{rupees(t.total)}</span></div>
      </div>
      {err && <p role="alert" className="text-sm text-danger-text">{err}</p>}
      <button className="btn-primary self-end" disabled={busy || !lines.length} onClick={make}>{busy ? "Saving…" : "Make bill"}</button>
    </section>
  );
}

export function TakePayment({ id, duePaise, phone, isOwner, canCancel, printOn = false }: { id: string; duePaise: number; phone: string; isOwner: boolean; canCancel: boolean; printOn?: boolean }) {
  const router = useRouter();
  const [amount, setAmount] = useState(duePaise ? String(duePaise / 100) : "");
  const [method, setMethod] = useState("upi");
  const [ref, setRef] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState<{ url: string; whatsapp: string | null; text: string } | null>(null);

  async function pay() {
    setBusy(true); setErr("");
    const r = await call(`/api/studio/clinic/bills/${id}/pay`, "POST", { amount, method, reference: ref });
    setBusy(false);
    if (!r.ok) return setErr(r.error);
    setRef("");
    router.refresh();
  }
  async function receipt() {
    setBusy(true); setErr("");
    const r = await call(`/api/studio/clinic/bills/${id}/link`, "POST", {});
    setBusy(false);
    if (!r.ok) return setErr(r.error);
    const d = r.data as { url: string; whatsapp: string | null; text: string };
    setLink(d);
    if (d.whatsapp) window.open(d.whatsapp, "_blank", "noopener");
  }
  return (
    <div className="flex flex-col gap-4">
      {duePaise > 0 && (
        <section className="card flex flex-col gap-3 p-5">
          <h2 className="text-lg font-semibold">Take payment</h2>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Paid by">
            {[["upi", "UPI"], ["card", "Card"], ["cash", "Cash"], ["other", "Other"]].map(([k, l]) => (
              <button key={k} aria-pressed={method === k} onClick={() => setMethod(k)} className={`rounded-xl border px-4 py-2.5 text-sm font-semibold ${method === k ? "border-2 border-navy bg-navy-tint text-navy-deep" : "border-line bg-white"}`}>{l}</button>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col"><span className="label">Amount (₹). Less than due = part payment</span><input className="field text-lg font-semibold" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
            {method !== "cash" && <label className="flex flex-col"><span className="label">{method === "upi" ? "UPI reference (optional)" : "Slip or reference (optional)"}</span><input className="field" value={ref} onChange={(e) => setRef(e.target.value)} /></label>}
          </div>
          <button className="btn-primary" disabled={busy || !amount} onClick={pay}>Record payment</button>
        </section>
      )}
      <section className="card flex flex-col gap-3 p-5">
        <h2 className="text-lg font-semibold">Receipt</h2>
        <p className="text-sm text-body">{phone ? "Opens WhatsApp with the receipt link and the next visit, ready to send from the clinic's number." : "This patient has no mobile number. Copy the link to share it."}</p>
        <div className="flex flex-wrap gap-2">
          <button className="btn-primary" disabled={busy} onClick={receipt}>{phone ? "Send receipt on WhatsApp" : "Get receipt link"}</button>
          {printOn && <a className="btn-ghost" href={`/studio/bill/${id}/print`} target="_blank" rel="noopener">Print bill</a>}
          {link && <a className="btn-ghost" href={link.url} target="_blank" rel="noopener">Open receipt</a>}
          {link && <button className="btn-ghost" onClick={() => navigator.clipboard?.writeText(link.url)}>Copy link</button>}
        </div>
        {link && <p className="break-all rounded-xl bg-paper-soft p-3 text-xs text-body">{link.text}</p>}
      </section>
      {isOwner && canCancel && (
        <button className="btn-danger self-start" disabled={busy} onClick={async () => {
          const reason = prompt("Why is this bill cancelled?");
          if (!reason) return;
          const r = await call(`/api/studio/clinic/bills/${id}/cancel`, "POST", { reason });
          if (!r.ok) return setErr(r.error);
          router.refresh();
        }}>Cancel bill</button>
      )}
      {err && <p role="alert" className="text-sm text-danger-text">{err}</p>}
    </div>
  );
}

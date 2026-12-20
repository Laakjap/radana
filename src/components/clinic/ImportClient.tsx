"use client";
// Reads a CSV in the browser, matches its columns, checks every row with Radana
// (nothing saved), then imports in batches. Repeats and existing patients are skipped.
import { useState } from "react";
import { call } from "./api";

type Field = "name" | "phone" | "gender" | "age" | "dob" | "alerts";
const FIELDS: [Field, string, RegExp][] = [
  ["name", "Name", /^(patient\s*)?(full\s*)?name$|^patient$/i],
  ["phone", "Mobile", /mobile|phone|contact|cell|whatsapp/i],
  ["gender", "Gender", /gender|sex/i],
  ["age", "Age", /^age$|age\s*\(|years/i],
  ["dob", "Date of birth", /dob|birth/i],
  ["alerts", "Medical alerts", /alert|allerg|medical|history|condition/i],
];
const BATCH = 200;

/** A small CSV reader: commas or semicolons, quoted fields, quotes doubled inside. */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, "");
  const firstLine = src.split(/\r?\n/, 1)[0] ?? "";
  const sep = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (q) {
      if (c === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === sep) { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim()));
}

type Result = { added: number; skipped: number; errors: { row: number; message: string }[] };

export default function ImportClient() {
  const [rows, setRows] = useState<string[][]>([]);
  const [map, setMap] = useState<Record<Field, number>>({ name: -1, phone: -1, gender: -1, age: -1, dob: -1, alerts: -1 });
  const [check, setCheck] = useState<Result | null>(null);
  const [done, setDone] = useState<Result | null>(null);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const head = rows[0] ?? [];
  const body = rows.slice(1);

  async function onFile(f: File | undefined) {
    setErr(""); setCheck(null); setDone(null);
    if (!f) return;
    if (/\.xlsx?$/i.test(f.name)) return setErr("That's an Excel file. In Excel choose File → Save as → CSV, then pick the CSV here.");
    if (f.size > 5_000_000) return setErr("That file is over 5 MB. Split it, or ask Radana to import it for you.");
    const r = parseCsv(await f.text());
    if (r.length < 2) return setErr("No rows found. The first row should be the column names.");
    if (r.length > 5001) return setErr("That's over 5,000 patients. Split the file, or ask Radana to import it for you.");
    setRows(r);
    const m = { name: -1, phone: -1, gender: -1, age: -1, dob: -1, alerts: -1 } as Record<Field, number>;
    for (const [k, , re] of FIELDS) m[k] = r[0].findIndex((h) => re.test(h.trim()));
    setMap(m);
  }

  /** Rows as Radana fields, without repeats inside the file. */
  function picked() {
    const seen = new Set<string>();
    const out: { rowNo: number; data: Record<Field, string> }[] = [];
    body.forEach((r, i) => {
      const data = Object.fromEntries(FIELDS.map(([k]) => [k, map[k] >= 0 ? (r[map[k]] ?? "").trim() : ""])) as Record<Field, string>;
      const k = `${data.name.toLowerCase()}|${data.phone.replace(/\D/g, "").slice(-10)}`;
      if (seen.has(k)) return;
      seen.add(k);
      out.push({ rowNo: i + 2, data });
    });
    return out;
  }

  async function run(dryRun: boolean) {
    if (map.name < 0) return setErr("Pick which column has the patient's name.");
    setErr(""); setBusy(dryRun ? "Checking…" : "Importing…");
    const list = picked();
    const total: Result = { added: 0, skipped: body.length - list.length, errors: [] };
    for (let i = 0; i < list.length; i += BATCH) {
      const part = list.slice(i, i + BATCH);
      const r = await call("/api/studio/clinic/patients/import", "POST", { rows: part.map((x) => x.data), dryRun, firstRow: part[0].rowNo });
      if (!r.ok) { setBusy(""); return setErr(r.error); }
      const d = r.data as unknown as Result;
      total.added += d.added; total.skipped += d.skipped;
      // The server numbers rows from firstRow in order; map back to the file's row numbers.
      total.errors.push(...d.errors.map((e) => ({ row: part[e.row - part[0].rowNo]?.rowNo ?? e.row, message: e.message })));
      if (!dryRun) setBusy(`Importing… ${Math.min(i + BATCH, list.length)} of ${list.length}`);
    }
    setBusy("");
    if (dryRun) setCheck(total); else { setDone(total); setCheck(null); }
  }

  return (
    <div className="flex flex-col gap-4">
      <section className="card flex flex-col gap-3 p-5">
        <label className="flex flex-col gap-1.5"><span className="font-semibold">1. Choose the CSV file</span>
          <input type="file" accept=".csv,text/csv" onChange={(e) => onFile(e.target.files?.[0])} className="text-sm" /></label>
        <p className="text-xs text-muted">Columns Radana reads: name (needed), mobile, gender, age or date of birth, medical alerts. Other columns are ignored. Nothing is saved until you press Import.</p>
      </section>

      {rows.length > 1 && (
        <section className="card flex flex-col gap-3 p-5">
          <span className="font-semibold">2. Match the columns · {body.length} rows found</span>
          <div className="grid gap-3 sm:grid-cols-3">
            {FIELDS.map(([k, label]) => (
              <label key={k} className="flex flex-col"><span className="label">{label}{k === "name" ? " (needed)" : ""}</span>
                <select className="field" value={map[k]} onChange={(e) => { setMap({ ...map, [k]: Number(e.target.value) }); setCheck(null); }}>
                  <option value={-1}>Not in the file</option>
                  {head.map((h, i) => <option key={i} value={i}>{h || `Column ${i + 1}`}</option>)}
                </select>
              </label>
            ))}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="text-xs text-muted"><tr>{FIELDS.map(([k, l]) => <th key={k} className="p-2">{l}</th>)}</tr></thead>
              <tbody>{body.slice(0, 5).map((r, i) => <tr key={i} className="border-t border-line-soft">{FIELDS.map(([k]) => <td key={k} className="p-2">{map[k] >= 0 ? r[map[k]] : ""}</td>)}</tr>)}</tbody>
            </table>
            <p className="pt-1 text-xs text-muted">First 5 rows.</p>
          </div>
          <button className="btn-ghost self-start" disabled={!!busy} onClick={() => run(true)}>3. Check the file</button>
        </section>
      )}

      {busy && <p className="text-sm text-navy-deep" aria-live="polite">{busy}</p>}
      {err && <p role="alert" className="rounded-xl bg-danger-tint p-3 text-sm text-danger-text">{err}</p>}

      {check && (
        <section className="card flex flex-col gap-3 p-5">
          <p className="text-sm"><strong>{check.added}</strong> patients will be added. <strong>{check.skipped}</strong> skipped (already in Radana, repeated, or blank).{check.errors.length > 0 && <> <strong className="text-danger-text">{check.errors.length}</strong> rows have problems and will be left out.</>}</p>
          {check.errors.length > 0 && (
            <ul className="max-h-48 overflow-y-auto rounded-xl bg-paper p-3 text-xs text-body">
              {check.errors.slice(0, 100).map((e) => <li key={e.row}>Row {e.row}: {e.message}</li>)}
            </ul>
          )}
          {check.added > 0 && <button className="btn-primary self-start" disabled={!!busy} onClick={() => confirm(`Import ${check.added} patients?`) && run(false)}>Import {check.added} patients</button>}
        </section>
      )}

      {done && (
        <section className="card flex flex-col gap-2 border-teal p-5">
          <p className="font-semibold text-ink">Imported {done.added} patients.</p>
          <p className="text-sm text-body">{done.skipped} skipped{done.errors.length ? `, ${done.errors.length} rows left out` : ""}. Each patient got a P-number. <a href="/studio/patients">See patients</a></p>
        </section>
      )}
    </div>
  );
}

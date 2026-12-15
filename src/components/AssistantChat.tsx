"use client";
import { useEffect, useRef, useState } from "react";

type Proposal = { id: string; tool: string; summary: string; token: string; state?: "busy" | "done" | "dismissed" | "failed"; result?: string };
type Turn = { role: "user" | "assistant"; text: string; looked?: string[]; proposals?: Proposal[] };

const OPS_STARTERS = [
  "How is Radana doing this month?",
  "Who is overdue or due this week?",
  "Which clinics are quiet and need a call?",
  "What's waiting for my approval?",
];
const OPS_HINT = "Try: \"Move Smile Care to Advanced\", \"Change Sai Smile's hours to Mon–Sat 10–8 and publish\", \"Record ₹7,078 UPI from Radha for 1 month\".";

/** Linkify setup links and URLs in replies; everything else stays plain text. */
function Text({ s }: { s: string }) {
  const parts = s.split(/(https?:\/\/[^\s)]+)/g);
  return <>{parts.map((p, i) => (/^https?:\/\//.test(p) ? <a key={i} href={p} target="_blank" rel="noopener" className="break-all">{p}</a> : <span key={i}>{p}</span>))}</>;
}

/** The chat window for Ask Radana AI. Ops uses the defaults; Studio passes its own endpoints. */
export default function AssistantChat({ initial, endpoint = "/api/ops/assistant", confirmEndpoint = "/api/ops/assistant/confirm", storageKey = "radana-ops-assistant", starters = OPS_STARTERS, hint = OPS_HINT, title = "What do you want to know or change?" }: { initial: string; endpoint?: string; confirmEndpoint?: string; storageKey?: string; starters?: string[]; hint?: string; title?: string }) {
  const KEY = storageKey;
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const started = useRef(false);

  useEffect(() => {
    try { const raw = sessionStorage.getItem(KEY); if (raw) setTurns(JSON.parse(raw)); } catch { /* storage off */ }
  }, [KEY]);
  useEffect(() => {
    try { sessionStorage.setItem(KEY, JSON.stringify(turns.slice(-40))); } catch { /* storage off */ }
    end.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [turns, KEY]);
  useEffect(() => {
    if (initial && !started.current) { started.current = true; void send(initial); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial]);

  async function send(text: string) {
    const q = text.trim();
    if (!q || busy) return;
    setError("");
    setInput("");
    const next: Turn[] = [...turns, { role: "user", text: q }];
    setTurns(next);
    setBusy(true);
    try {
      const res = await fetch(endpoint, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ turns: next.map((t) => ({ role: t.role, text: t.text })) }) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || "Something went wrong.");
      setTurns([...next, { role: "assistant", text: j.reply, looked: j.looked, proposals: j.proposals }]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
      setTurns(next);
    } finally {
      setBusy(false);
    }
  }

  function patch(id: string, p: Partial<Proposal>) {
    setTurns((ts) => ts.map((t) => (t.proposals ? { ...t, proposals: t.proposals.map((x) => (x.id === id ? { ...x, ...p } : x)) } : t)));
  }

  async function confirm(p: Proposal) {
    patch(p.id, { state: "busy" });
    try {
      const res = await fetch(confirmEndpoint, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: p.token }) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || "That didn't work.");
      patch(p.id, { state: "done", result: j.message });
      setTurns((ts) => [...ts, { role: "assistant", text: `Done: ${j.message}` }]);
    } catch (e) {
      patch(p.id, { state: "failed", result: e instanceof Error ? e.message : "That didn't work." });
    }
  }

  return (
    <div className="card flex min-h-[60vh] flex-col">
      <div className="flex-1 space-y-4 overflow-y-auto p-5" aria-live="polite">
        {turns.length === 0 && (
          <div className="py-6 text-center">
            <p className="font-serif text-xl text-ink">{title}</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {starters.map((s) => <button key={s} onClick={() => send(s)} className="rounded-full border border-line bg-white px-3.5 py-2 text-sm text-body hover:border-navy">{s}</button>)}
            </div>
            <p className="mt-4 text-xs text-muted">{hint}</p>
          </div>
        )}
        {turns.map((t, i) => (
          <div key={i} className={t.role === "user" ? "flex justify-end" : ""}>
            <div className={t.role === "user" ? "max-w-[80%] rounded-2xl rounded-br-md bg-ink px-4 py-2.5 text-sm text-white" : "max-w-[92%]"}>
              {t.role === "assistant" && t.looked && t.looked.length > 0 && (
                <p className="mb-1.5 text-[11px] uppercase tracking-wide text-muted">Looked at: {Array.from(new Set(t.looked)).join(" · ")}</p>
              )}
              <div className={`whitespace-pre-wrap text-sm leading-relaxed ${t.role === "assistant" ? "text-body" : ""}`}><Text s={t.text} /></div>
              {t.proposals?.map((p) => (
                <div key={p.id} className={`mt-3 rounded-xl border p-3.5 ${p.state === "done" ? "border-teal bg-teal-tint" : p.state === "failed" ? "border-danger bg-danger-tint" : "border-navy bg-navy-tint"}`}>
                  <p className="text-xs font-semibold uppercase tracking-wide text-navy-deep">Proposed change</p>
                  <p className="mt-1 text-sm font-medium text-ink">{p.summary}</p>
                  {p.result && <p className="mt-1.5 text-sm"><Text s={p.result} /></p>}
                  {!p.state || p.state === "busy" ? (
                    <div className="mt-2.5 flex gap-2">
                      <button onClick={() => confirm(p)} disabled={p.state === "busy"} className="btn-primary px-4 py-1.5 text-sm">{p.state === "busy" ? "Doing it…" : "Confirm"}</button>
                      <button onClick={() => patch(p.id, { state: "dismissed" })} disabled={p.state === "busy"} className="btn-ghost px-4 py-1.5 text-sm">Dismiss</button>
                    </div>
                  ) : (
                    <p className="mt-1.5 text-xs font-semibold text-muted">{p.state === "done" ? "Done" : p.state === "dismissed" ? "Dismissed" : "Not done"}</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
        {busy && <p className="text-sm text-muted">Thinking…</p>}
        <div ref={end} />
      </div>
      {error && <p role="alert" className="mx-5 mb-2 rounded-xl bg-danger-tint p-2.5 text-sm text-danger-text">{error}</p>}
      <form onSubmit={(e) => { e.preventDefault(); void send(input); }} className="flex gap-2 border-t border-line-soft p-4">
        <label htmlFor="msg" className="sr-only">Message</label>
        <input id="msg" value={input} onChange={(e) => setInput(e.target.value)} className="field flex-1" placeholder="Ask or tell Radana AI…" autoComplete="off" />
        <button className="btn-primary" disabled={busy || !input.trim()}>Send</button>
        {turns.length > 0 && <button type="button" onClick={() => { setTurns([]); setError(""); }} className="btn-ghost">New chat</button>}
      </form>
    </div>
  );
}

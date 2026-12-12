"use client";
// Records the consult in pieces of about 25 seconds (Sarvam takes up to 30 s per request).
// Each piece is a complete audio file, sent as soon as it ends; nothing is saved on the device.
import { useEffect, useRef, useState } from "react";

const PIECE_MS = 25_000;

function pickType() {
  if (typeof MediaRecorder === "undefined") return "";
  for (const t of ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"]) if (MediaRecorder.isTypeSupported(t)) return t;
  return "";
}

export default function Recorder({ visitId, onPiece, onStop, disabled }: { visitId: string; onPiece: (chars: number) => void; onStop: () => void; disabled?: boolean }) {
  const [consent, setConsent] = useState(false);
  const [state, setState] = useState<"idle" | "recording" | "paused">("idle");
  const [secs, setSecs] = useState(0);
  const [sending, setSending] = useState(0);
  const [err, setErr] = useState("");
  const stream = useRef<MediaStream | null>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const cut = useRef<ReturnType<typeof setTimeout> | null>(null);
  const live = useRef(false);
  const pending = useRef(0);

  async function send(blob: Blob) {
    if (!blob.size) return;
    pending.current++;
    setSending(pending.current);
    const form = new FormData();
    form.append("audio", blob, "piece");
    form.append("consent", "yes");
    try {
      const res = await fetch(`/api/studio/clinic/visits/${visitId}/audio`, { method: "POST", body: form });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) setErr(j.error || "A piece didn't go through.");
      else { setErr(""); onPiece(j.total ?? 0); }
    } catch { setErr("No connection. The next piece will try again."); }
    pending.current--;
    setSending(pending.current);
  }

  function startPiece() {
    if (!stream.current || !live.current) return;
    const type = pickType();
    const r = new MediaRecorder(stream.current, type ? { mimeType: type } : undefined);
    const chunks: Blob[] = [];
    r.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    r.onstop = () => { send(new Blob(chunks, { type: r.mimeType || type })); if (live.current) startPiece(); };
    r.start();
    rec.current = r;
    cut.current = setTimeout(() => r.state === "recording" && r.stop(), PIECE_MS);
  }

  async function start() {
    setErr("");
    try {
      stream.current ??= await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch { return setErr("The browser didn't allow the microphone. Allow it in the address bar and try again."); }
    live.current = true;
    setState("recording");
    timer.current = setInterval(() => setSecs((s) => s + 1), 1000);
    startPiece();
  }
  function halt() {
    live.current = false;
    if (cut.current) clearTimeout(cut.current);
    if (timer.current) clearInterval(timer.current);
    if (rec.current?.state === "recording") rec.current.stop();
  }
  function pause() { halt(); setState("paused"); }
  function finish() {
    halt();
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    setState("idle");
    // Let the last piece upload before drafting.
    const wait = setInterval(() => { if (pending.current === 0) { clearInterval(wait); onStop(); } }, 400);
  }
  useEffect(() => () => { live.current = false; stream.current?.getTracks().forEach((t) => t.stop()); }, []);

  const mm = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;
  return (
    <div className="flex flex-col gap-3">
      <label className="flex items-start gap-2 text-sm text-mist">
        <input type="checkbox" className="mt-1" checked={consent} disabled={state !== "idle" || disabled} onChange={(e) => setConsent(e.target.checked)} />
        <span>I asked the patient and they agreed to this consultation being recorded for notes. The audio isn&apos;t kept.</span>
      </label>
      <div className="flex flex-wrap items-center gap-2">
        {state !== "recording" && <button className="btn bg-gold-light text-ink hover:bg-gold-light/90" disabled={!consent || disabled || typeof window === "undefined"} onClick={start}>{state === "paused" ? "Resume" : "Record"}</button>}
        {state === "recording" && <button className="btn border border-ink-line text-paper" onClick={pause}>Pause</button>}
        {state !== "idle" && <button className="btn bg-gold-light text-ink" onClick={finish}>Stop and draft notes</button>}
        {state === "recording" && <span className="flex items-center gap-2 text-sm text-paper"><span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[#F08A6B]" aria-hidden="true" />Recording {mm}</span>}
        {state === "paused" && <span className="text-sm text-mist">Paused at {mm}</span>}
        {sending > 0 && <span className="text-xs text-mist">Sending…</span>}
      </div>
      {err && <p role="alert" className="text-sm text-[#F5B7A6]">{err}</p>}
    </div>
  );
}

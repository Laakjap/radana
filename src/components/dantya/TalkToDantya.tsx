"use client";
// The "Talk to Dantya" demo: tap once, then talk. Dantya speaks, listens, and the card fills in.
import { useEffect, useRef, useState } from "react";
import { call } from "@/components/clinic/api";
import { DANTYA, LANGS, type Lang } from "@/lib/dantya/config";
import type { Turn } from "@/lib/dantya/turn";
import { voice, type VoiceError } from "@/lib/voice";

const VOICE_LANG: Record<Lang, string> = { en: "en-IN", hi: "hi-IN" };
const LABEL: Record<Lang, string> = { en: "English", hi: "हिन्दी" };
const TRY: Record<Lang, string> = { en: "I have tooth pain. Can I come tomorrow evening?", hi: "मेरे दाँत में दर्द है। क्या मैं कल शाम आ सकती हूँ?" };
type Mode = "idle" | "thinking" | "speaking" | "listening" | "waiting";
const ERR: Record<VoiceError, string> = {
  blocked: "The browser didn't allow the microphone. Allow it in the address bar, then tap the mic. You can also type.",
  silence: "I didn't hear anything. Tap the mic and try again.",
  network: "Speech needs an internet connection. Check it and tap the mic, or type.",
  other: "The microphone isn't working in this browser. Try Chrome, or type.",
};

export default function TalkToDantya() {
  const [lang, setLang] = useState<Lang>("en");
  const [mode, setMode] = useState<Mode>("idle");
  const [log, setLog] = useState<{ who: "d" | "you"; text: string }[]>([]);
  const [turn, setTurn] = useState<Turn | null>(null);
  const [partial, setPartial] = useState("");
  const [typed, setTyped] = useState("");
  const [err, setErr] = useState("");
  const [canListen, setCanListen] = useState(true);
  const stopListening = useRef<(() => void) | null>(null);
  const run = useRef(0); // a newer conversation or tap makes older callbacks do nothing
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => { setCanListen(voice.canListen()); return () => { run.current++; stopListening.current?.(); voice.stopSpeaking(); }; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { end.current?.scrollIntoView({ block: "nearest" }); }, [log, partial]);

  function quiet() { run.current++; stopListening.current?.(); stopListening.current = null; voice.stopSpeaking(); setPartial(""); return run.current; }

  function listen(t: Turn, l: Lang = lang) {
    const me = quiet();
    if (!voice.canListen()) return setMode("waiting");
    setErr(""); setMode("listening");
    stopListening.current = voice.listen(VOICE_LANG[l], {
      onPartial: (x) => me === run.current && setPartial(x),
      onFinal: (x) => { if (me === run.current) void send(x, t, l); },
      onError: (e) => { if (me === run.current) { setPartial(""); setErr(ERR[e]); setMode("waiting"); } },
    });
  }

  async function send(text: string, from: Turn | null, l: Lang = lang) {
    const me = quiet();
    setErr(""); setMode("thinking");
    if (from) setLog((x) => [...x, { who: "you", text }]);
    else { setLog([]); setTurn(null); }
    const r = await call("/api/demo/dantya", "POST", from ? { state: from.state, text, lang: l } : { lang: l });
    if (me !== run.current) return;
    if (!r.ok) { setErr(r.error); setMode(from ? "waiting" : "idle"); return; }
    const t = r.data as unknown as Turn;
    setTurn(t);
    setLog((x) => [...x, { who: "d", text: t.say }]);
    setMode("speaking");
    await voice.speak(t.say, VOICE_LANG[l]);
    if (me !== run.current) return;
    if (t.step === "booked") setMode("waiting"); else listen(t, l);
  }

  const booked = turn?.step === "booked", urgent = turn?.step === "urgent";
  const d = turn?.details;
  const rows: [string, string | undefined][] = [["Name", d?.name], ["Phone", d?.phone], ["Problem", d?.problem], ["Time", d?.when]];
  const hint = mode === "listening" ? "Listening. Go ahead" : mode === "speaking" ? "Speaking. Tap to interrupt" : mode === "thinking" ? "One moment…" : booked ? "" : canListen ? "Tap to talk" : "Type your reply below";

  return (
    <section className="mx-auto flex max-w-[1000px] flex-col gap-5 px-5 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl sm:text-4xl">Talk to {DANTYA.name}</h1>
          <p className="text-body">AI receptionist · {DANTYA.clinic} (demo clinic)</p>
        </div>
        <div className="flex gap-2" role="group" aria-label="Language">
          {LANGS.map((l) => <button key={l} lang={l} aria-pressed={l === lang} className={l === lang ? "btn-primary" : "btn-ghost"} onClick={() => { if (l === lang) return; setLang(l); if (turn || mode === "thinking") void send("", null, l); }}>{LABEL[l]}</button>)}
        </div>
      </div>
      <p className="rounded-xl bg-gold-tint p-3 text-sm text-gold-text"><strong>This demo is shared.</strong> Use a made-up name and number, and no real health details. Your browser turns your speech into text; Chrome uses Google for this. Radana doesn&apos;t record audio.</p>

      <div className="grid items-start gap-5 md:grid-cols-[1.6fr_1fr]">
        <div className="card flex flex-col gap-4 p-5">
          <div className="flex max-h-[46vh] min-h-[220px] flex-col gap-2.5 overflow-y-auto text-[15px]" role="log" aria-label="Conversation" tabIndex={0}>
            {!log.length && <p className="m-auto max-w-[300px] text-center text-muted">Try: <span lang={lang}>&ldquo;{TRY[lang]}&rdquo;</span></p>}
            {log.map((m, i) => (
              <p key={i} className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 ${m.who === "d" ? "self-start bg-paper text-ink" : "self-end bg-navy text-white"}`}><span className="sr-only">{m.who === "d" ? `${DANTYA.name}: ` : "You: "}</span>{m.text}</p>
            ))}
            {partial && <p className="max-w-[88%] self-end rounded-2xl bg-navy-tint px-3.5 py-2.5 text-navy-deep" aria-hidden>{partial}</p>}
            <div ref={end} />
          </div>
          {err && <p role="alert" className="rounded-xl bg-danger-tint p-3 text-sm text-danger-text">{err}</p>}
          {!turn && <button className="btn-primary self-center px-6 py-3.5 text-base" disabled={mode === "thinking"} onClick={() => send("", null)}>{mode === "thinking" ? "Connecting…" : "Start talking"}</button>}
          {turn && !booked && (
            <>
              <div className="flex flex-col items-center gap-2">
                <button aria-label={mode === "listening" ? "Stop listening" : "Talk"} disabled={mode === "thinking" || !canListen}
                  onClick={() => { if (mode === "listening") { quiet(); setMode("waiting"); } else listen(turn); }}
                  className={`flex h-16 w-16 items-center justify-center rounded-full text-white disabled:opacity-40 ${mode === "listening" ? "bg-teal-deep ring-8 ring-teal-tint" : "bg-navy hover:bg-navy-deep"}`}>
                  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
                </button>
                <span className="text-sm text-body" aria-live="polite">{hint}</span>
              </div>
              <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); const x = typed.trim(); if (x && mode !== "thinking") { setTyped(""); void send(x, turn); } }}>
                <label htmlFor="say" className="sr-only">Type instead</label>
                <input id="say" className="field" placeholder="Or type instead" maxLength={400} autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} onFocus={() => { if (mode === "listening") { quiet(); setMode("waiting"); } }} />
                <button className="btn-ghost" disabled={mode === "thinking"}>Send</button>
              </form>
            </>
          )}
        </div>

        <div className="card flex flex-col gap-1 p-5 text-sm">
          <h2 className="font-serif text-xl">Your booking</h2>
          <dl>{rows.map(([k, v]) => <div key={k} className="flex justify-between gap-4 border-t border-line-soft py-2.5"><dt className="text-muted">{k}</dt><dd className={`text-right ${v ? "font-semibold" : "text-muted"}`}>{v || "–"}</dd></div>)}</dl>
          <p className={`mt-1 rounded-xl p-3 font-semibold ${booked ? "bg-teal-tint text-teal-deep" : urgent ? "bg-danger-tint text-danger-text" : "bg-paper-soft text-body"}`}>{booked ? "Booked" : urgent ? "Urgent. Reception has been alerted" : "Not booked until you say yes"}</p>
          {urgent && <a className="btn-primary mt-2 no-underline" href="/demo/enter?role=reception">See it at reception</a>}
          {booked && <a className="btn-primary mt-2 no-underline" href={`/demo/enter?role=reception&date=${turn.bookedDate}`}>See it at reception</a>}
          {turn && <button className="btn-ghost mt-2" onClick={() => send("", null)}>Start again</button>}
        </div>
      </div>
    </section>
  );
}

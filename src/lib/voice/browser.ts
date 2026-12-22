// Voice from the browser itself (Web Speech API): free, no key, works in Chrome, Edge and Safari.
// Chrome sends the microphone audio to Google to turn it into text. Radana never receives audio.
import type { VoiceProvider } from "./types";

interface Rec {
  lang: string; continuous: boolean; interimResults: boolean;
  start(): void; abort(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
}
const recognition = () => {
  if (typeof window === "undefined") return null;
  const w = window as unknown as Record<string, (new () => Rec) | undefined>;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};
const PAUSE_MS = 1300;
const PAUSE_IN_NUMBER_MS = 2600; // people pause halfway through a phone number
const NOTHING_MS = 9000;

function voiceFor(lang: string) {
  const all = window.speechSynthesis.getVoices();
  const tag = (v: SpeechSynthesisVoice) => v.lang.replace("_", "-").toLowerCase();
  return all.find((v) => tag(v) === lang.toLowerCase()) ?? all.find((v) => tag(v).startsWith(lang.slice(0, 2).toLowerCase())) ?? null;
}

export const browserVoice: VoiceProvider = {
  id: "browser",
  canListen: () => !!recognition(),
  listen(lang, h) {
    const R = recognition();
    if (!R) { h.onError("other"); return () => {}; }
    const rec = new R();
    rec.lang = lang;
    rec.interimResults = true;
    rec.continuous = !/android/i.test(navigator.userAgent); // Android repeats words in continuous mode
    let heard = "", over = false;
    let timer = setTimeout(() => finish(), NOTHING_MS);
    const close = () => { over = true; clearTimeout(timer); try { rec.abort(); } catch { /* already stopped */ } };
    const finish = () => { if (over) return; close(); if (heard) h.onFinal(heard); else h.onError("silence"); };
    rec.onresult = (e) => {
      if (over) return;
      heard = Array.from(e.results).map((r) => r[0].transcript.trim()).join(" ").trim();
      h.onPartial(heard);
      const digits = heard.replace(/\D/g, "").length;
      clearTimeout(timer);
      timer = setTimeout(finish, digits >= 4 && digits < 10 && /\d\W*$/.test(heard) ? PAUSE_IN_NUMBER_MS : PAUSE_MS);
    };
    rec.onerror = (e) => {
      if (over || e.error === "no-speech" || e.error === "aborted") return; // onend follows
      close();
      h.onError(e.error === "not-allowed" || e.error === "service-not-allowed" || e.error === "audio-capture" ? "blocked" : e.error === "network" ? "network" : "other");
    };
    rec.onend = finish;
    try { rec.start(); } catch { close(); h.onError("other"); }
    return close;
  },
  speak(text, lang) {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return Promise.resolve();
    window.speechSynthesis.cancel();
    return new Promise((done) => {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = lang;
      const v = voiceFor(lang);
      if (v) u.voice = v;
      // Some browsers never report the end; don't leave the caller waiting.
      const t = setTimeout(done, 4000 + text.length * 110);
      u.onend = u.onerror = () => { clearTimeout(t); done(); };
      window.speechSynthesis.speak(u);
    });
  },
  stopSpeaking() { if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel(); },
};

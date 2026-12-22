// The voice layer: speech in, speech out, nothing else. The conversation itself
// (src/lib/dantya/turn.ts) only sees text, so a voice provider can be swapped, or a phone line
// added later, without touching what Dantya says or books.
export type VoiceError = "blocked" | "silence" | "network" | "other";
export interface ListenHandlers {
  onPartial: (text: string) => void;
  onFinal: (text: string) => void;
  onError: (e: VoiceError) => void;
}
export interface VoiceProvider {
  id: string;
  canListen(): boolean;
  /** Listens for one turn. Returns a function that stops listening and drops what was heard. */
  listen(lang: string, h: ListenHandlers): () => void;
  /** Resolves when it has finished speaking (or straight away if it can't speak). */
  speak(text: string, lang: string): Promise<void>;
  stopSpeaking(): void;
}

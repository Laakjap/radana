// The voice provider in use. To change it, write another VoiceProvider and return it here.
import type { VoiceProvider } from "./types";
import { browserVoice } from "./browser";

export const voice: VoiceProvider = browserVoice;
export type { VoiceProvider, VoiceError } from "./types";

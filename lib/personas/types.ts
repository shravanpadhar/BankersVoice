import type { PersonaId } from "../types";

export interface VoiceConfig {
  ttsProvider: "Google" | "Amazon" | "ElevenLabs";
  /** Voice id as Twilio lists it in the ConversationRelay voice tool. Owner picks final ids. */
  voice: string;
  hindiVoice: string;
  transcriptionProvider: "Deepgram" | "Google";
  speechModel?: string;
  /** Spell "EMI" as "E M I" if this voice mispronounces it. */
  spellEmi?: boolean;
}

export interface Persona {
  id: PersonaId;
  name: string;
  department: string;
  gender: "female" | "male" | "neutral";
  voiceCharacter: string;
  color: string;
  tagline: string;
  voice: VoiceConfig;
  greeting: (firstName: string, scenarioIntro: string) => string;
}

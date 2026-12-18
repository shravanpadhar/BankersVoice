import type { Persona } from "../personas/types";

export const xmlEscape = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

const attrs = (o: Record<string, string | undefined>) =>
  Object.entries(o).filter(([, v]) => v !== undefined && v !== "").map(([k, v]) => `${k}="${xmlEscape(v!)}"`).join(" ");

export interface RelayTwimlOpts {
  wsUrl: string;
  actionUrl: string;
  persona: Persona;
  welcomeGreeting: string;
  ttsLanguage?: "en-IN" | "hi-IN";
  params?: Record<string, string>;
}

/**
 * <Connect action><ConversationRelay/></Connect>. TwiML attribute names per
 * https://www.twilio.com/docs/voice/twiml/connect/conversationrelay (modified 2026-12-04).
 * Transcription uses Deepgram "multi" so Hinglish is understood from the first word.
 */
export function conversationRelayTwiml(o: RelayTwimlOpts): string {
  const v = o.persona.voice;
  const tts = o.ttsLanguage ?? "en-IN";
  const cr = attrs({
    url: o.wsUrl,
    welcomeGreeting: o.welcomeGreeting,
    welcomeGreetingInterruptible: "any",
    ttsLanguage: tts,
    ttsProvider: v.ttsProvider,
    voice: tts === "hi-IN" ? v.hindiVoice : v.voice,
    transcriptionLanguage: "multi",
    transcriptionProvider: v.transcriptionProvider,
    speechModel: v.speechModel,
    interruptible: "any",
  });
  const langs = [
    `<Language ${attrs({ code: "en-IN", ttsProvider: v.ttsProvider, voice: v.voice })}/>`,
    `<Language ${attrs({ code: "hi-IN", ttsProvider: v.ttsProvider, voice: v.hindiVoice })}/>`,
  ].join("");
  const params = Object.entries(o.params ?? {}).map(([name, value]) => `<Parameter ${attrs({ name, value })}/>`).join("");
  return `<?xml version="1.0" encoding="UTF-8"?><Response><Connect ${attrs({ action: o.actionUrl })}><ConversationRelay ${cr}>${langs}${params}</ConversationRelay></Connect></Response>`;
}

export const sayHangupTwiml = (message: string) =>
  `<?xml version="1.0" encoding="UTF-8"?><Response><Say language="en-IN">${xmlEscape(message)}</Say><Hangup/></Response>`;

export const hangupTwiml = () => `<?xml version="1.0" encoding="UTF-8"?><Response><Hangup/></Response>`;

export const twimlResponse = (xml: string, status = 200) =>
  new Response(xml, { status, headers: { "Content-Type": "text/xml; charset=utf-8" } });

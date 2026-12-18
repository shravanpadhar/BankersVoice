import { z } from "zod";

/**
 * Twilio ConversationRelay WebSocket protocol (checked against
 * https://www.twilio.com/docs/voice/conversationrelay/websocket-messages, modified 2026-11-18).
 *
 * Twilio → app:  setup {sessionId, callSid, from, to, direction, customParameters, ...}
 *                prompt {voicePrompt, lang, last}
 *                interrupt {utteranceUntilInterrupt, durationUntilInterruptMs}
 *                dtmf {digit}
 *                info {name, value}
 *                error {description}
 * App → Twilio:  text {token, last, lang?, interruptible?, preemptible?}
 *                play {source, loop?, preemptible?, interruptible?}
 *                sendDigits {digits}
 *                language {ttsLanguage?, transcriptionLanguage?, ttsProvider?, voice?, ...}
 *                end {handoffData?: string}
 * Ten consecutive malformed outgoing messages close the socket (1007), so only send what is built here.
 */

export const setupMsg = z.object({
  type: z.literal("setup"),
  sessionId: z.string().optional(),
  callSid: z.string().optional(),
  accountSid: z.string().optional(),
  from: z.string().optional(),
  to: z.string().optional(),
  direction: z.string().optional(),
  customParameters: z.record(z.string(), z.string()).optional(),
}).passthrough();

export const promptMsg = z.object({
  type: z.literal("prompt"),
  voicePrompt: z.string(),
  lang: z.string().optional(),
  last: z.boolean().optional().default(true),
}).passthrough();

export const interruptMsg = z.object({
  type: z.literal("interrupt"),
  utteranceUntilInterrupt: z.string().optional().default(""),
  durationUntilInterruptMs: z.number().optional(),
}).passthrough();

export const dtmfMsg = z.object({ type: z.literal("dtmf"), digit: z.string() }).passthrough();
export const errorMsg = z.object({ type: z.literal("error"), description: z.string().optional().default("") }).passthrough();
export const infoMsg = z.object({ type: z.literal("info"), name: z.string().optional(), value: z.unknown().optional() }).passthrough();

export const incomingMsg = z.discriminatedUnion("type", [setupMsg, promptMsg, interruptMsg, dtmfMsg, errorMsg, infoMsg]);
export type IncomingMsg = z.infer<typeof incomingMsg>;

export function parseIncoming(raw: string | Buffer | ArrayBuffer | Buffer[]): IncomingMsg | null {
  try {
    const text = typeof raw === "string" ? raw
      : Array.isArray(raw) ? Buffer.concat(raw).toString("utf8")
      : raw instanceof ArrayBuffer ? Buffer.from(raw).toString("utf8")
      : raw.toString("utf8");
    const r = incomingMsg.safeParse(JSON.parse(text));
    return r.success ? r.data : null;
  } catch {
    return null;
  }
}

export const textFrame = (token: string, last: boolean, lang?: string) =>
  JSON.stringify(lang ? { type: "text", token, last, lang } : { type: "text", token, last });

export const endFrame = (handoffData?: Record<string, unknown>) =>
  JSON.stringify(handoffData ? { type: "end", handoffData: JSON.stringify(handoffData) } : { type: "end" });

export const languageFrame = (ttsLanguage: string, transcriptionLanguage?: string) =>
  JSON.stringify(transcriptionLanguage ? { type: "language", ttsLanguage, transcriptionLanguage } : { type: "language", ttsLanguage });

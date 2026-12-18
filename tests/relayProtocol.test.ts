import { describe, expect, it } from "vitest";
import { endFrame, languageFrame, parseIncoming, textFrame } from "@/lib/twilio/relayProtocol";

describe("ConversationRelay protocol", () => {
  it("parses Twilio messages", () => {
    expect(parseIncoming(JSON.stringify({ type: "setup", sessionId: "VX1", callSid: "CA1", customParameters: { a: "b" } }))).toMatchObject({ type: "setup", callSid: "CA1" });
    expect(parseIncoming(JSON.stringify({ type: "prompt", voicePrompt: "hello", lang: "en-IN", last: true }))).toMatchObject({ type: "prompt", voicePrompt: "hello" });
    expect(parseIncoming(JSON.stringify({ type: "interrupt", utteranceUntilInterrupt: "Your EMI", durationUntilInterruptMs: 900 }))).toMatchObject({ type: "interrupt", utteranceUntilInterrupt: "Your EMI" });
    expect(parseIncoming(Buffer.from(JSON.stringify({ type: "dtmf", digit: "1" })))).toMatchObject({ type: "dtmf" });
    expect(parseIncoming("not json")).toBeNull();
    expect(parseIncoming(JSON.stringify({ type: "unknown" }))).toBeNull();
  });
  it("builds outgoing frames", () => {
    expect(JSON.parse(textFrame("Hi", false))).toEqual({ type: "text", token: "Hi", last: false });
    expect(JSON.parse(endFrame({ reason: "handoff", next: "rao" }))).toEqual({ type: "end", handoffData: JSON.stringify({ reason: "handoff", next: "rao" }) });
    expect(JSON.parse(languageFrame("hi-IN"))).toEqual({ type: "language", ttsLanguage: "hi-IN" });
  });
});

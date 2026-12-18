import { describe, expect, it } from "vitest";
import { PERSONAS } from "@/lib/personas";
import { conversationRelayTwiml, sayHangupTwiml, xmlEscape } from "@/lib/twilio/twiml";

describe("TwiML builder", () => {
  it("builds ConversationRelay TwiML per persona", () => {
    const xml = conversationRelayTwiml({
      wsUrl: "wss://example.test/api/relay?st=abc&x=1",
      actionUrl: "https://example.test/api/twiml/action?sid=1",
      persona: PERSONAS.arjun,
      welcomeGreeting: "Good day, this is Arjun & co <AI>.",
    });
    expect(xml).toMatchInlineSnapshot(`"<?xml version="1.0" encoding="UTF-8"?><Response><Connect action="https://example.test/api/twiml/action?sid=1"><ConversationRelay url="wss://example.test/api/relay?st=abc&amp;x=1" welcomeGreeting="Good day, this is Arjun &amp; co &lt;AI&gt;." welcomeGreetingInterruptible="any" ttsLanguage="en-IN" ttsProvider="Google" voice="en-IN-Neural2-B" transcriptionLanguage="multi" transcriptionProvider="Deepgram" speechModel="nova-3-general" interruptible="any"><Language code="en-IN" ttsProvider="Google" voice="en-IN-Neural2-B"/><Language code="hi-IN" ttsProvider="Google" voice="hi-IN-Neural2-B"/></ConversationRelay></Connect></Response>"`);
  });
  it("uses the Hindi voice when the session is in Hindi", () => {
    expect(conversationRelayTwiml({ wsUrl: "wss://x", actionUrl: "https://x", persona: PERSONAS.priya, welcomeGreeting: "Namaste", ttsLanguage: "hi-IN" })).toContain('voice="hi-IN-Neural2-A"');
  });
  it("escapes XML", () => {
    expect(xmlEscape(`a&b<c>"d'`)).toBe("a&amp;b&lt;c&gt;&quot;d&apos;");
    expect(sayHangupTwiml("x")).toContain("<Hangup/>");
  });
});

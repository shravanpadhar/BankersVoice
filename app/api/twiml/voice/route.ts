import { createCallSession } from "@/lib/agent/session";
import { getConfig, signingSecret, voiceAvailable } from "@/lib/config";
import { getStore } from "@/lib/db";
import { getPersona } from "@/lib/personas";
import { verifyToken, signToken } from "@/lib/security/sessionToken";
import { forbidden, readTwilioForm } from "@/lib/twilio/signature";
import { conversationRelayTwiml, sayHangupTwiml, twimlResponse } from "@/lib/twilio/twiml";
import { baseUrl, relayWsUrl } from "@/lib/twilio/urls";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Twilio webhook for browser calls (TwiML App), admin PSTN dials (?st=) and inbound calls to the
 * Twilio number (no token → helpline greeter). Returns ConversationRelay TwiML.
 */
export async function POST(req: Request) {
  const { ok, params } = await readTwilioForm(req);
  if (!ok) return forbidden();
  const cfg = getConfig();
  if (!voiceAvailable(cfg)) return twimlResponse(sayHangupTwiml("The Nova Demo Bank voice demo is currently offline. Please try the text demo on the website."));

  try {
    const store = getStore();
    const secret = signingSecret(cfg);
    const st = params.sessionToken ?? new URL(req.url).searchParams.get("st");
    let session = null;
    let greeting = "";
    const tok = verifyToken(st, secret);

    if (tok) {
      session = await store.getSession(tok.sid);
      if (!session || session.endedAt) return twimlResponse(sayHangupTwiml("This demo session has expired. Please start a new call."));
      const turns = await store.listTurns(session.id);
      greeting = turns.find((t) => t.role === "assistant")?.text ?? "";
    } else if (st) {
      return twimlResponse(sayHangupTwiml("This demo session has expired. Please start a new call."));
    } else {
      // Inbound PSTN call to the Twilio number: helpline router, no customer.
      const created = await createCallSession(store, { mode: "voice", scenarioId: "helpline_inbound", customerId: null, twilioCallSid: params.CallSid });
      session = created.session;
      greeting = created.greeting;
    }
    if (params.CallSid && !session.twilioCallSid) await store.updateSession(session.id, { twilioCallSid: params.CallSid });

    const persona = getPersona(session.personaId);
    const base = baseUrl(req);
    const xml = conversationRelayTwiml({
      wsUrl: relayWsUrl(signToken({ sid: session.id, m: "relay" }, secret, 300), req),
      actionUrl: `${base}/api/twiml/action?sid=${session.id}`,
      persona,
      welcomeGreeting: greeting || persona.greeting("there", ""),
      ttsLanguage: session.state.language === "hi-IN" ? "hi-IN" : "en-IN",
    });
    return twimlResponse(xml);
  } catch (e) {
    console.error("[twiml/voice]", (e as Error).message);
    return twimlResponse(sayHangupTwiml("Sorry, the demo hit a problem. Please try again later."));
  }
}

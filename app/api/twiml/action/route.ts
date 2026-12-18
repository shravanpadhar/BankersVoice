import { after } from "next/server";
import { applyHandoffToSession } from "@/lib/agent/engine";
import { analyseSession } from "@/lib/agent/postcall";
import { finaliseSession } from "@/lib/agent/session";
import { getConfig, signingSecret } from "@/lib/config";
import { getStore } from "@/lib/db";
import { getPersona } from "@/lib/personas";
import { getAnalysisRouter } from "@/lib/runtime";
import { signToken } from "@/lib/security/sessionToken";
import { forbidden, readTwilioForm } from "@/lib/twilio/signature";
import { conversationRelayTwiml, hangupTwiml, twimlResponse } from "@/lib/twilio/twiml";
import { baseUrl, relayWsUrl } from "@/lib/twilio/urls";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** <Connect action>: ConversationRelay session ended. Handoff → new persona TwiML; else hang up. */
export async function POST(req: Request) {
  const { ok, params } = await readTwilioForm(req);
  if (!ok) return forbidden();
  const store = getStore();
  const sid = new URL(req.url).searchParams.get("sid");
  const session = sid ? await store.getSession(sid) : null;
  if (!session) return twimlResponse(hangupTwiml());

  let handoff: { reason?: string; next?: string } = {};
  try { handoff = params.HandoffData ? JSON.parse(params.HandoffData) : {}; } catch { handoff = {}; }

  if (handoff.reason === "handoff" && session.state.handoffPending) {
    const greeting = await applyHandoffToSession(store, session);
    if (greeting) {
      await store.addTurn({ sessionId: session.id, role: "assistant", personaId: session.personaId, text: greeting });
      const cfg = getConfig();
      const base = baseUrl(req);
      return twimlResponse(conversationRelayTwiml({
        wsUrl: relayWsUrl(signToken({ sid: session.id, m: "relay" }, signingSecret(cfg), 300), req),
        actionUrl: `${base}/api/twiml/action?sid=${session.id}`,
        persona: getPersona(session.personaId),
        welcomeGreeting: greeting,
        ttsLanguage: session.state.language === "hi-IN" ? "hi-IN" : "en-IN",
      }));
    }
  }

  const reason = handoff.reason ?? (params.SessionStatus === "failed" ? "relay_failed" : "completed");
  await finaliseSession(store, session, reason);
  after(() => analyseSession(store, getAnalysisRouter(), session.id).catch((e) => console.error("[postcall]", e?.message)));
  return twimlResponse(hangupTwiml());
}

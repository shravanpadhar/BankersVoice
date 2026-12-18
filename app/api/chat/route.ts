import { after } from "next/server";
import { z } from "zod";
import { AgentSession, type EngineEvent } from "@/lib/agent/engine";
import { analyseSession } from "@/lib/agent/postcall";
import { createCallSession, finaliseSession, SessionError } from "@/lib/agent/session";
import { getConfig, hasAnyLlm, signingSecret } from "@/lib/config";
import { getStore } from "@/lib/db";
import { errorJson, json, safe } from "@/lib/http";
import { getPersona } from "@/lib/personas";
import { getAnalysisRouter, getLiveRouter } from "@/lib/runtime";
import { clientIp, consumeTextSession, hashIp } from "@/lib/security/rateLimit";
import { signToken, verifyToken } from "@/lib/security/sessionToken";
import { verifyTurnstile } from "@/lib/security/turnstile";
import { passcodeMatches } from "@/lib/security/passcode";
import { baseUrl } from "@/lib/twilio/urls";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("start"), scenarioId: z.string().max(60), customerId: z.string().uuid().nullable().optional(), turnstileToken: z.string().max(4096).optional() }),
  z.object({ action: z.literal("turn"), sessionId: z.string().uuid(), token: z.string().max(2048), text: z.string().min(1).max(1000) }),
  z.object({ action: z.literal("end"), sessionId: z.string().uuid(), token: z.string().max(2048) }),
]);

export const POST = safe(async (req: Request) => {
  const cfg = getConfig();
  const store = getStore();
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return errorJson("Invalid request", 400);
  const b = parsed.data;
  const isEval = passcodeMatches(req.headers.get("x-eval-token"), cfg.EVAL_TOKEN);

  if (b.action === "start") {
    if (!hasAnyLlm(cfg)) return errorJson("No LLM provider is configured on the server.", 503, "no_llm");
    const ip = clientIp(req.headers);
    if (!isEval) {
      if (!(await verifyTurnstile(b.turnstileToken, cfg.TURNSTILE_SECRET_KEY, ip))) return errorJson("Bot check failed. Please retry.", 403, "turnstile");
      const lim = await consumeTextSession(store, hashIp(ip, cfg.IP_HASH_SALT));
      if (!lim.ok) return errorJson("Today's text demo limit for your network is used up.", 429, "limit");
    }
    try {
      const { session, greeting } = await createCallSession(store, {
        mode: "text", scenarioId: b.scenarioId, customerId: b.customerId ?? null, ipHash: hashIp(ip, cfg.IP_HASH_SALT),
      });
      const p = getPersona(session.personaId);
      return json({
        sessionId: session.id, token: signToken({ sid: session.id, m: "text" }, signingSecret(cfg), 3600),
        greeting, persona: { id: p.id, name: p.name, department: p.department, color: p.color },
      });
    } catch (e) {
      if (e instanceof SessionError) return errorJson(e.message, 400, e.code);
      throw e;
    }
  }

  const tok = verifyToken(b.token, signingSecret(cfg));
  if (!tok || tok.sid !== b.sessionId) return errorJson("Session expired. Start a new conversation.", 401, "token");

  if (b.action === "end") {
    const s = await store.getSession(b.sessionId);
    if (s) {
      await finaliseSession(store, s, "user_hangup");
      after(() => analyseSession(store, getAnalysisRouter(), s.id).catch((e) => console.error("[postcall]", e?.message)));
    }
    return json({ ok: true });
  }

  const agent = await AgentSession.load({ store, router: getLiveRouter(), mode: "text", baseUrl: baseUrl(req) }, b.sessionId);
  if (!agent) return errorJson("Unknown session", 404);
  if (agent.ended) return errorJson("This call has ended.", 409, "ended");

  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      let ended = false;
      const emit = (e: EngineEvent) => {
        if (e.type === "end") ended = true;
        controller.enqueue(enc.encode(`data: ${JSON.stringify(e.type === "handoff" ? { ...e, persona: personaInfo(e.next) } : e)}\n\n`));
      };
      try {
        await agent.handleUserTurn(b.text, emit, req.signal);
      } catch (err) {
        controller.enqueue(enc.encode(`data: ${JSON.stringify({ type: "system", message: "Error: " + (err as Error).message.slice(0, 100) })}\n\n`));
      }
      controller.enqueue(enc.encode(`data: ${JSON.stringify({ type: "persona", persona: personaInfo(agent.persona.id) })}\n\n`));
      controller.enqueue(enc.encode("data: [DONE]\n\n"));
      controller.close();
      if (ended) {
        const s = await store.getSession(b.sessionId);
        if (s) {
          await finaliseSession(store, s, "agent_end");
          after(() => analyseSession(store, getAnalysisRouter(), s.id).catch((e) => console.error("[postcall]", e?.message)));
        }
      }
    },
  });
  return new Response(stream, { headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-store", Connection: "keep-alive" } });
});

function personaInfo(id: string) {
  const p = getPersona(id);
  return { id: p.id, name: p.name, department: p.department, color: p.color };
}

import { z } from "zod";
import { createCallSession, SessionError } from "@/lib/agent/session";
import { getConfig, signingSecret, voiceAvailable } from "@/lib/config";
import { getStore } from "@/lib/db";
import { errorJson, json, safe } from "@/lib/http";
import { getPersona } from "@/lib/personas";
import { clientIp, consumeCall, hashIp } from "@/lib/security/rateLimit";
import { signToken } from "@/lib/security/sessionToken";
import { verifyTurnstile } from "@/lib/security/turnstile";
import { createVoiceToken } from "@/lib/twilio/token";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const body = z.object({
  scenarioId: z.string().max(60),
  customerId: z.string().uuid().nullable().optional(),
  turnstileToken: z.string().max(4096).optional(),
});

/** Twilio Voice access token + signed sessionToken that /api/twiml/voice exchanges for a relay URL. */
export const POST = safe(async (req: Request) => {
  const cfg = getConfig();
  if (!voiceAvailable(cfg)) return errorJson("Voice demo is switched off. Text Mode is still available.", 503, "voice_disabled");
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return errorJson("Invalid request", 400);
  const ip = clientIp(req.headers);
  if (!(await verifyTurnstile(parsed.data.turnstileToken, cfg.TURNSTILE_SECRET_KEY, ip))) return errorJson("Bot check failed. Please retry.", 403, "turnstile");

  const store = getStore();
  const ipHash = hashIp(ip, cfg.IP_HASH_SALT);
  const lim = await consumeCall(store, ipHash, cfg.PER_IP_DAILY_CALLS, cfg.DAILY_CALL_LIMIT);
  if (!lim.ok) {
    return errorJson(
      lim.reason === "per_ip" ? "Today's voice demo limit is used up. Text Mode is still free." : "Today's global voice budget is used up. Text Mode is still free.",
      429, "limit",
    );
  }
  try {
    const { session } = await createCallSession(store, { mode: "voice", scenarioId: parsed.data.scenarioId, customerId: parsed.data.customerId ?? null, ipHash });
    const p = getPersona(session.personaId);
    return json({
      token: createVoiceToken(`web-${session.id.slice(0, 8)}`),
      sessionToken: signToken({ sid: session.id, m: "voice" }, signingSecret(cfg), 300),
      sessionId: session.id,
      maxCallSeconds: cfg.MAX_CALL_SECONDS,
      persona: { id: p.id, name: p.name, department: p.department, color: p.color },
    });
  } catch (e) {
    if (e instanceof SessionError) return errorJson(e.message, 400, e.code);
    throw e;
  }
});

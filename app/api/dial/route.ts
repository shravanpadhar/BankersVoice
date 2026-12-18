import { z } from "zod";
import { withinCallingHours } from "@/lib/agent/guardrails";
import { createCallSession, SessionError } from "@/lib/agent/session";
import { getConfig, signingSecret, voiceAvailable } from "@/lib/config";
import { getStore } from "@/lib/db";
import { errorJson, json, safe } from "@/lib/http";
import { isAllowedDialNumber, passcodeMatches } from "@/lib/security/passcode";
import { signToken } from "@/lib/security/sessionToken";
import { twilioClient } from "@/lib/twilio/token";
import { baseUrl } from "@/lib/twilio/urls";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const body = z.object({
  passcode: z.string().max(200),
  to: z.string().max(20),
  scenarioId: z.string().max(60),
  customerId: z.string().uuid(),
});

/** Admin-only outbound PSTN call to an allowlisted number, inside 08:00–19:00 IST. */
export const POST = safe(async (req: Request) => {
  const cfg = getConfig();
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success) return errorJson("Invalid request", 400);
  if (!passcodeMatches(p.data.passcode, cfg.ADMIN_PASSCODE)) return errorJson("Wrong passcode", 401, "passcode");
  if (!isAllowedDialNumber(p.data.to, cfg.allowedDialNumbers)) return errorJson("Number is not on the allowlist", 403, "allowlist");
  if (!withinCallingHours()) return errorJson("Outbound calls are only allowed 08:00–19:00 IST", 403, "quiet_hours");
  if (!voiceAvailable(cfg) || !cfg.TWILIO_PHONE_NUMBER) return errorJson("Voice/PSTN is not configured", 503, "voice_disabled");

  try {
    const store = getStore();
    const { session } = await createCallSession(store, { mode: "voice", scenarioId: p.data.scenarioId, customerId: p.data.customerId });
    const st = signToken({ sid: session.id, m: "voice" }, signingSecret(cfg), 300);
    const base = baseUrl(req);
    const call = await twilioClient().calls.create({
      to: p.data.to.replace(/[\s()-]/g, ""),
      from: cfg.TWILIO_PHONE_NUMBER,
      url: `${base}/api/twiml/voice?st=${encodeURIComponent(st)}`,
      statusCallback: `${base}/api/twiml/status`,
      statusCallbackEvent: ["completed"],
      timeLimit: cfg.MAX_CALL_SECONDS + 30,
    });
    await store.updateSession(session.id, { twilioCallSid: call.sid });
    return json({ ok: true, sessionId: session.id });
  } catch (e) {
    if (e instanceof SessionError) return errorJson(e.message, 400, e.code);
    throw e;
  }
});

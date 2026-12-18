import { upgradeWebSocket } from "@vercel/functions";
import { getConfig, signingSecret } from "@/lib/config";
import { getStore } from "@/lib/db";
import { getLiveRouter } from "@/lib/runtime";
import { attachRelay, type RelaySocket } from "@/lib/twilio/relayHandler";
import { validateSignature } from "@/lib/twilio/signature";
import { baseUrl } from "@/lib/twilio/urls";

/**
 * ConversationRelay WebSocket on Vercel Functions (upgradeWebSocket from @vercel/functions ≥3.10,
 * Fluid compute; see https://vercel.com/docs/functions/websockets). `next dev` can't upgrade:
 * test locally with `vercel dev` or scripts/ws-smoke-test.ts against a deploy.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(req: Request) {
  const cfg = getConfig();
  const u = new URL(req.url);
  const st = u.searchParams.get("st");
  const sig = req.headers.get("x-twilio-signature");
  if (sig) {
    const wsUrl = `${baseUrl(req).replace(/^http/, "ws")}${u.pathname}${u.search}`;
    if (!validateSignature(cfg.TWILIO_AUTH_TOKEN, sig, wsUrl, {})) return new Response("Forbidden", { status: 403 });
  }
  return upgradeWebSocket((ws) => {
    attachRelay(ws as unknown as RelaySocket, st, {
      store: getStore(),
      router: getLiveRouter(),
      secret: signingSecret(cfg),
      maxCallSeconds: cfg.MAX_CALL_SECONDS,
      baseUrl: baseUrl(req),
      log: (m) => console.log(m),
    });
  });
}

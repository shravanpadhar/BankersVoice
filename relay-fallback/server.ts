/**
 * Standalone ConversationRelay WebSocket server (Phase 10, only if Vercel WebSockets misbehave).
 * Same engine as the Vercel route. Deploy as a Hugging Face Space (Docker, port 7860), then set
 * RELAY_WS_URL=wss://<space>.hf.space/relay in Vercel so TwiML points here.
 */
import { createServer } from "node:http";
import { WebSocketServer } from "ws";
import { getConfig, signingSecret } from "../lib/config";
import { getStore } from "../lib/db";
import { getLiveRouter } from "../lib/runtime";
import { attachRelay, type RelaySocket } from "../lib/twilio/relayHandler";
import { validateSignature } from "../lib/twilio/signature";

const cfg = getConfig();
const port = Number(process.env.PORT ?? 7860);
const publicWs = (process.env.RELAY_WS_URL ?? "").replace(/\/$/, "");

const server = createServer((req, res) => {
  if (req.url === "/" || req.url === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true, service: "bankersvoice-relay" }));
    return;
  }
  res.writeHead(404).end();
});

const wss = new WebSocketServer({ noServer: true });

server.on("upgrade", (req, socket, head) => {
  const u = new URL(req.url ?? "/", "http://local");
  if (u.pathname !== "/relay") { socket.destroy(); return; }
  const sig = req.headers["x-twilio-signature"];
  if (typeof sig === "string" && publicWs) {
    if (!validateSignature(cfg.TWILIO_AUTH_TOKEN, sig, `${publicWs}${u.search}`, {})) {
      socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
      socket.destroy();
      return;
    }
  }
  wss.handleUpgrade(req, socket, head, (ws) => {
    attachRelay(ws as unknown as RelaySocket, u.searchParams.get("st"), {
      store: getStore(),
      router: getLiveRouter(),
      secret: signingSecret(cfg),
      maxCallSeconds: cfg.MAX_CALL_SECONDS,
      baseUrl: cfg.PUBLIC_BASE_URL,
      log: (m) => console.log(m),
    });
  });
});

server.listen(port, () => console.log(`relay listening on :${port} (/relay)`));

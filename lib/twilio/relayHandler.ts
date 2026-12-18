import { AgentSession, WRAP_UP_LINE, type EngineEvent } from "../agent/engine";
import type { Store } from "../db/store";
import type { LlmRouter } from "../llm/router";
import { verifyToken } from "../security/sessionToken";
import { endFrame, languageFrame, parseIncoming, textFrame } from "./relayProtocol";

/** Minimal socket surface shared by Vercel's upgradeWebSocket socket and the `ws` package. */
export interface RelaySocket {
  send(data: string): void;
  close(code?: number, reason?: string): void;
  on(event: "message", cb: (data: unknown) => void): void;
  on(event: "close", cb: () => void): void;
}

export interface RelayDeps {
  store: Store;
  router: LlmRouter;
  secret: string;
  maxCallSeconds: number;
  baseUrl?: string;
  log?: (msg: string) => void;
}

/** Rough TTS duration so `end` is sent after the goodbye has been spoken. */
export const speechMs = (text: string) => Math.min(9000, 600 + text.split(/\s+/).filter(Boolean).length * 380);

export function attachRelay(ws: RelaySocket, st: string | null, deps: RelayDeps) {
  const log = deps.log ?? (() => undefined);
  const payload = verifyToken(st, deps.secret);
  if (!payload) {
    log("relay: invalid or expired st token");
    ws.close(1008, "invalid token");
    return;
  }
  const sessionId = payload.sid;
  let agent: AgentSession | null = null;
  let current: AbortController | null = null;
  let closed = false;
  let ending = false;
  const timers: ReturnType<typeof setTimeout>[] = [];
  const send = (s: string) => { if (!closed) try { ws.send(s); } catch { /* socket gone */ } };

  const endLater = (data: Record<string, unknown>, afterText: string) => {
    if (ending) return;
    ending = true;
    timers.push(setTimeout(() => { send(endFrame(data)); }, speechMs(afterText)));
  };

  const startTimers = () => {
    const started = new Date(agent!.session.startedAt).getTime();
    const elapsed = Date.now() - started;
    const wrapAt = Math.max(1000, (deps.maxCallSeconds - 15) * 1000 - elapsed);
    const endAt = Math.max(2000, deps.maxCallSeconds * 1000 - elapsed);
    timers.push(setTimeout(async () => {
      if (!agent || ending) return;
      current?.abort();
      agent.session.state.wrapUpSent = true;
      await agent.say(WRAP_UP_LINE, (e) => e.type === "text" && send(textFrame(e.token, e.last))).catch(() => undefined);
    }, wrapAt));
    timers.push(setTimeout(() => {
      if (ending) return;
      ending = true;
      send(endFrame({ reason: "time_cap", sid: sessionId }));
    }, endAt));
  };

  const runTurn = async (text: string) => {
    if (!agent || agent.ended || ending) return;
    current?.abort();
    const ctrl = new AbortController();
    current = ctrl;
    let spoken = "";
    const emit = (e: EngineEvent) => {
      if (ctrl.signal.aborted && e.type === "text") return;
      switch (e.type) {
        case "text":
          spoken += e.token;
          send(textFrame(e.token, e.last));
          break;
        case "language":
          if (e.lang === "hi-IN") send(languageFrame("hi-IN"));
          break;
        case "handoff":
          endLater({ reason: "handoff", next: e.next, sid: sessionId }, spoken);
          break;
        case "end":
          endLater({ reason: "end_call", disposition: e.disposition, sid: sessionId }, spoken);
          break;
        default:
          break;
      }
    };
    try {
      await agent.handleUserTurn(text, emit, ctrl.signal);
    } catch (err) {
      log(`relay: turn failed ${(err as Error).message}`);
      send(textFrame("Sorry, something went wrong on my side.", true));
    } finally {
      if (current === ctrl) current = null;
    }
  };

  ws.on("message", async (raw) => {
    const msg = parseIncoming(raw as string);
    if (!msg) return;
    switch (msg.type) {
      case "setup": {
        agent = await AgentSession.load({ store: deps.store, router: deps.router, mode: "voice", baseUrl: deps.baseUrl }, sessionId);
        if (!agent) { ws.close(1008, "unknown session"); return; }
        if (msg.callSid && !agent.session.twilioCallSid) {
          await deps.store.updateSession(sessionId, { twilioCallSid: msg.callSid }).catch(() => undefined);
        }
        startTimers();
        break;
      }
      case "prompt":
        if (msg.last !== false) void runTurn(msg.voicePrompt);
        break;
      case "interrupt":
        current?.abort();
        agent?.noteInterruption(msg.utteranceUntilInterrupt);
        break;
      case "error":
        log(`relay: twilio error ${msg.description}`);
        break;
      default:
        break;
    }
  });

  ws.on("close", () => {
    closed = true;
    current?.abort();
    timers.forEach(clearTimeout);
  });
}

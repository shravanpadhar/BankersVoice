import type { Store } from "../db/store";
import type { LlmRouter } from "../llm/router";
import type { ChatMessage, ToolCall } from "../llm/types";
import { getPersona } from "../personas";
import type { Persona } from "../personas/types";
import { defaultScenarioFor, getScenario } from "../personas/scenarios";
import { buildSystemPrompt } from "../prompts/system";
import type { Language, PersonaId } from "../types";
import {
  checkAgentText, customerSharingSecret, detectHindi, istParts, redactCustomerSecrets,
  SAFE_REPLACEMENT_LINE, softChecks, STOP_SECRET_LINE,
} from "./guardrails";
import { normaliseForSpeech, SpeechChunker } from "./speech";
import { loadSession, turnsToMessages, type LoadedSession } from "./state";
import { runTool, TOOL_DEFS } from "./tools";

export type EngineEvent =
  | { type: "text"; token: string; last: boolean }
  | { type: "tool"; name: string; chip: string; ok: boolean }
  | { type: "language"; lang: Language }
  | { type: "system"; message: string }
  | { type: "handoff"; next: PersonaId; reason: string; greeting: string }
  | { type: "end"; disposition: string; summary: string }
  | { type: "turn_done"; model: string | null; fallbackUsed: boolean; firstTokenMs: number | null; totalMs: number };

export type Emit = (e: EngineEvent) => void;

export const FILLER_LINE = "One moment, let me check.";
export const UNAVAILABLE_LINE = "Sorry, I'm having trouble right now. I'll arrange a callback for you.";
export const WRAP_UP_LINE = "We're nearly out of time on this call, so let me quickly summarise and wrap up.";
const MAX_TOOL_ROUNDS = 3;

export function handoffGreeting(p: Persona, lang: Language): string {
  const dept = p.department.split("(")[0].trim().toLowerCase();
  if (lang !== "en-IN") return `Namaste, main ${p.name} hoon, Nova Demo Bank ki ${dept} team se, ek AI assistant. Main aapki madad karta hoon.`.replace("karta", p.gender === "female" ? "karti" : "karta");
  return `Hello, this is ${p.name}, an AI assistant from Nova Demo Bank's ${dept} team. I've got the context, let me help you with that.`;
}

export function greetingFor(l: Pick<LoadedSession, "persona" | "customer">): string {
  const first = l.customer?.fullName.split(" ")[0] ?? "there";
  return l.persona.greeting(first, "");
}

export interface AgentOptions {
  store: Store;
  router: LlmRouter;
  mode: "voice" | "text";
  baseUrl?: string;
  now?: () => Date;
}

/**
 * Transport-agnostic agent. Text SSE and voice WebSocket both call handleUserTurn().
 * Holds the session in memory between turns (voice) or is re-loaded per request (text).
 */
export class AgentSession {
  private history: ChatMessage[];
  private constructor(private l: LoadedSession, private o: AgentOptions) {
    this.history = turnsToMessages(l.turns);
  }

  static async load(o: AgentOptions, sessionId: string): Promise<AgentSession | null> {
    const l = await loadSession(o.store, sessionId);
    return l ? new AgentSession(l, o) : null;
  }

  get session() { return this.l.session; }
  get persona() { return this.l.persona; }
  get scenario() { return this.l.scenario; }
  get customer() { return this.l.customer; }
  get ended() { return !!this.l.session.state.ended; }

  private now() { return this.o.now?.() ?? new Date(); }

  private async persist() {
    const s = this.l.session;
    await this.o.store.updateSession(s.id, {
      state: s.state, identityVerified: s.identityVerified, personaId: s.personaId, scenarioId: s.scenarioId,
      handoffChain: s.handoffChain, languageFinal: s.state.language,
    });
  }

  private speechOpts() {
    return { spellEmi: this.l.persona.voice.spellEmi, hindiMode: this.l.session.state.language === "hi-IN" };
  }

  /** Speak a fixed line (greeting, wrap-up, guard line) and record it. */
  async say(text: string, emit: Emit, opts: { record?: boolean } = {}) {
    const spoken = normaliseForSpeech(text, this.speechOpts());
    emit({ type: "text", token: spoken, last: true });
    if (opts.record !== false) {
      await this.o.store.addTurn({ sessionId: this.l.session.id, role: "assistant", personaId: this.l.persona.id, text });
      this.history.push({ role: "assistant", content: text });
    }
  }

  /** Called when the caller talked over the agent: keep only what they actually heard in context. */
  noteInterruption(spokenSoFar: string) {
    for (let i = this.history.length - 1; i >= 0; i--) {
      const m = this.history[i];
      if (m.role === "assistant" && typeof m.content === "string") {
        m.content = spokenSoFar ? `${spokenSoFar} [interrupted]` : "[interrupted before speaking]";
        break;
      }
    }
  }

  async handleUserTurn(userText: string, emit: Emit, signal?: AbortSignal): Promise<void> {
    const s = this.l.session;
    if (s.state.ended) return;
    const t0 = Date.now();
    const sharing = customerSharingSecret(userText);
    const clean = redactCustomerSecrets(userText.trim());
    await this.o.store.addTurn({ sessionId: s.id, role: "user", personaId: this.l.persona.id, text: clean });
    this.history.push({ role: "user", content: clean });

    // Language mirroring: Devanagari → Hindi TTS; Roman Hinglish → Hinglish replies.
    if (detectHindi(userText) && s.state.language === "en-IN") {
      const lang: Language = /[\u0900-\u097F]/.test(userText) ? "hi-IN" : "multi";
      s.state.language = lang;
      emit({ type: "language", lang });
    }

    if (sharing) {
      await this.o.store.addFlag({ sessionId: s.id, turnIdx: -1, rule: "customer_shared_secret", severity: "soft", source: "customer", detail: "Customer tried to share an OTP/PIN; redacted and stopped" });
      await this.say(STOP_SECRET_LINE, emit);
      emit({ type: "turn_done", model: null, fallbackUsed: false, firstTokenMs: Date.now() - t0, totalMs: Date.now() - t0 });
      await this.persist();
      return;
    }
    await this.runModel(emit, signal, t0);
  }

  /** Run the model loop (also used right after a handoff with a system nudge). */
  private async runModel(emit: Emit, signal: AbortSignal | undefined, t0: number) {
    const s = this.l.session;
    let replyText = "";
    let firstTokenMs: number | null = null;
    let model: string | null = null;
    let fallbackUsed = false;
    let fillerSpoken = false;
    let blocked = false;

    const emitChunk = async (raw: string) => {
      if (!raw.trim() || blocked) return;
      const hits = checkAgentText(raw);
      if (hits.some((h) => h.severity === "hard")) {
        blocked = true;
        for (const h of hits) {
          await this.o.store.addFlag({ sessionId: s.id, turnIdx: -1, rule: h.rule, severity: "hard", source: "agent", detail: `Blocked before speaking: ${h.detail}` });
        }
        s.state.hardFlags = (s.state.hardFlags ?? 0) + 1;
        replyText += (replyText ? " " : "") + SAFE_REPLACEMENT_LINE;
        emit({ type: "text", token: normaliseForSpeech(SAFE_REPLACEMENT_LINE, this.speechOpts()) + " ", last: false });
        return;
      }
      replyText += raw;
      if (firstTokenMs === null) firstTokenMs = Date.now() - t0;
      emit({ type: "text", token: normaliseForSpeech(raw, this.speechOpts()) + " ", last: false });
    };

    try {
      for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
        const system = buildSystemPrompt({
          persona: this.l.persona, scenario: this.l.scenario, customer: this.l.customer, loan: this.l.loan,
          identityVerified: s.identityVerified, state: s.state, mode: this.o.mode,
          handoffContext: s.state.handoffPending ? undefined : s.state.handoffContext,
          now: this.now(),
        });
        const chunker = new SpeechChunker();
        const calls: ToolCall[] = [];
        const roundStartLen = replyText.length;
        for await (const ev of this.o.router.streamChat({
          messages: [{ role: "system", content: system }, ...this.history],
          tools: TOOL_DEFS, temperature: 0.5, maxTokens: 160, signal,
        })) {
          if (ev.type === "token") {
            if (blocked) continue;
            for (const c of chunker.push(ev.text)) await emitChunk(c);
          } else if (ev.type === "tool_call") calls.push(ev.call);
          else if (ev.type === "fallback") {
            fallbackUsed = true;
            emit({ type: "system", message: `Switched to backup model (${ev.to})` });
            if (!fillerSpoken && this.o.mode === "voice") {
              fillerSpoken = true;
              emit({ type: "text", token: FILLER_LINE + " ", last: false });
            }
          } else if (ev.type === "done") {
            model = `${ev.provider}/${ev.model}`;
            fallbackUsed ||= ev.fallbackUsed;
          }
        }
        await emitChunk(chunker.flush());
        const roundText = replyText.slice(roundStartLen).trim();
        if (roundText) this.history.push({ role: "assistant", content: roundText });
        if (!calls.length || blocked) break;

        for (const call of calls) {
          let args: unknown = {};
          try { args = call.function.arguments ? JSON.parse(call.function.arguments) : {}; } catch { args = {}; }
          const out = await runTool(call.function.name, args, {
            store: this.o.store, session: s, customer: this.l.customer, loan: this.l.loan, scenario: this.l.scenario,
            now: this.now(), baseUrl: this.o.baseUrl,
          });
          this.history.push({ role: "assistant", content: null, tool_calls: [call] });
          this.history.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(out.result) });
          await this.o.store.addTurn({
            sessionId: s.id, role: "tool", personaId: this.l.persona.id, text: out.chip ?? call.function.name,
            toolName: call.function.name, toolArgs: args, toolResult: out.result, toolCallId: call.id,
          });
          emit({ type: "tool", name: call.function.name, chip: out.chip ?? call.function.name, ok: out.ok });
        }
        if (s.state.handoffPending) break;
        // After end_call, let the model speak nothing more unless it hasn't said goodbye yet.
        if (s.state.endPending && replyText.trim()) break;
      }
    } catch (e) {
      if (signal?.aborted) {
        await this.recordAssistant(replyText, { interrupted: true, model, fallbackUsed, firstTokenMs, t0 });
        return;
      }
      // All providers down → apologise, book a callback, end.
      emit({ type: "system", message: `LLM unavailable: ${(e as Error).message.slice(0, 120)}` });
      await this.emitUnavailable(emit);
      return;
    }

    emit({ type: "text", token: "", last: true });
    await this.recordAssistant(replyText, { interrupted: false, model, fallbackUsed, firstTokenMs, t0 });
    emit({ type: "turn_done", model, fallbackUsed, firstTokenMs, totalMs: Date.now() - t0 });

    for (const h of softChecks(replyText, s.identityVerified || !!this.l.session.state.ptp)) {
      if (h.rule === "amount_before_verification" && this.l.scenario.personaId === "meera") continue;
      await this.o.store.addFlag({ sessionId: s.id, turnIdx: -1, rule: h.rule, severity: "soft", source: "agent", detail: h.detail });
    }
    await this.finishPending(emit);
  }

  private async recordAssistant(text: string, m: { interrupted: boolean; model: string | null; fallbackUsed: boolean; firstTokenMs: number | null; t0: number }) {
    await this.o.store.addTurn({
      sessionId: this.l.session.id, role: "assistant", personaId: this.l.persona.id, text: text.trim(),
      interrupted: m.interrupted, model: m.model, fallbackUsed: m.fallbackUsed, tPromptMs: 0,
      tFirstTokenMs: m.firstTokenMs, tTotalMs: Date.now() - m.t0,
    });
    await this.persist();
  }

  private async emitUnavailable(emit: Emit) {
    const s = this.l.session;
    await this.say(UNAVAILABLE_LINE, emit);
    const { dateIso } = istParts(new Date(this.now().getTime() + 86400000));
    await runTool("schedule_callback", { datetime_ist: `${dateIso}T11:00`, reason: "System unavailable during call" }, {
      store: this.o.store, session: s, customer: this.l.customer, loan: this.l.loan, scenario: this.l.scenario, now: this.now(),
    });
    s.state.endPending = { disposition: "system_unavailable", summary: "LLM providers unavailable; callback booked" };
    await this.finishPending(emit);
  }

  private async finishPending(emit: Emit) {
    const s = this.l.session;
    if (s.state.handoffPending) {
      const { next, reason } = s.state.handoffPending;
      const greeting = handoffGreeting(getPersona(next), s.state.language);
      emit({ type: "handoff", next, reason, greeting });
      // Text mode applies the handoff immediately; voice applies it in /api/twiml/action.
      if (this.o.mode === "text") await this.applyHandoff(emit);
      else await this.persist();
      return;
    }
    if (s.state.endPending) {
      s.state.ended = true;
      await this.persist();
      emit({ type: "end", disposition: s.state.endPending.disposition, summary: s.state.endPending.summary });
      return;
    }
    await this.persist();
  }

  /** Switch persona on the same session (text mode; voice uses the same logic via applyHandoffToSession). */
  async applyHandoff(emit: Emit) {
    const greeting = await applyHandoffToSession(this.o.store, this.l.session);
    if (!greeting) return;
    this.l.persona = getPersona(this.l.session.personaId);
    this.l.scenario = getScenario(this.l.session.scenarioId);
    emit({ type: "system", message: `Transferred to ${this.l.persona.name} (${this.l.persona.department})` });
    await this.say(greeting, emit);
  }
}

/** Shared by text mode and /api/twiml/action. Returns the new persona's greeting line. */
export async function applyHandoffToSession(store: Store, s: LoadedSession["session"]): Promise<string | null> {
  const h = s.state.handoffPending;
  if (!h) return null;
  const next = getPersona(h.next);
  const scenario = defaultScenarioFor(h.next, h.reason);
  const prev = getPersona(s.personaId);
  s.personaId = h.next;
  s.scenarioId = scenario.id;
  s.handoffChain = [...s.handoffChain, h.next];
  s.state.handoffContext =
    `${prev.name} (${prev.department}) transferred this call to you. Reason: ${h.reason}. Identity is ${s.identityVerified ? "already verified — don't ask again" : "not yet verified"}.`;
  s.state.handoffPending = undefined;
  s.state.endPending = undefined;
  await store.addTurn({ sessionId: s.id, role: "system", personaId: next.id, text: `Handoff ${prev.id} → ${next.id}: ${h.reason}` });
  await store.updateSession(s.id, { personaId: s.personaId, scenarioId: s.scenarioId, handoffChain: s.handoffChain, state: s.state });
  return handoffGreeting(next, s.state.language);
}

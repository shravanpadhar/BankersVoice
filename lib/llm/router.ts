import { getConfig } from "../config";
import { createCooldowns, type CooldownStore } from "./cooldown";
import { geminiProvider } from "./providers/gemini";
import { groqProvider } from "./providers/groq";
import { openrouterProvider } from "./providers/openrouter";
import { ProviderError, type ChatRequest, type ProviderSpec, type StreamEvent, type ToolCall } from "./types";

export interface RouterOptions {
  providers: ProviderSpec[];
  cooldowns?: CooldownStore;
  firstTokenTimeoutMs?: number;
  now?: () => number;
}

export interface LlmRouter {
  streamChat(req: ChatRequest): AsyncIterable<StreamEvent>;
  completeJson(req: ChatRequest): Promise<{ text: string; provider: string; model: string }>;
  providers: ProviderSpec[];
}

/**
 * Order: GROQ primary → GROQ alt → Gemini → OpenRouter. A provider is committed once its first
 * chunk arrives; before that, 429s put it in cool-down and timeouts/errors move to the next one.
 */
export function createRouter(opts: RouterOptions): LlmRouter {
  const cooldowns = createCooldowns(opts.cooldowns);
  const timeoutMs = opts.firstTokenTimeoutMs ?? 2500;
  const now = opts.now ?? (() => Date.now());

  async function* streamChat(req: ChatRequest): AsyncIterable<StreamEvent> {
    const t0 = now();
    let prev: ProviderSpec | null = null;
    let lastErr = "no providers configured";
    let attempted = 0;

    for (const p of opts.providers) {
      if (req.signal?.aborted) return;
      if (await cooldowns.isCooling(p.provider, p.model)) {
        lastErr = `${p.provider}/${p.model} cooling down`;
        continue;
      }
      if (prev) yield { type: "fallback", from: `${prev.provider}/${prev.model}`, to: `${p.provider}/${p.model}`, reason: lastErr };
      prev = p;
      attempted++;

      const ctrl = new AbortController();
      const onOuterAbort = () => ctrl.abort();
      req.signal?.addEventListener("abort", onOuterAbort, { once: true });
      let timer: ReturnType<typeof setTimeout> | undefined;
      let committed = false;
      let firstTokenMs: number | null = null;
      const calls = new Map<number, ToolCall>();

      try {
        const timeout = new Promise<never>((_, rej) => {
          timer = setTimeout(() => {
            ctrl.abort();
            rej(new ProviderError(`${p.provider}: no first token in ${timeoutMs} ms`, 408));
          }, timeoutMs);
        });
        const iterable = await Promise.race([p.stream(req, ctrl.signal), timeout]);
        const it = iterable[Symbol.asyncIterator]();
        // First chunk must also arrive before the timeout.
        const first = await Promise.race([it.next(), timeout]);
        clearTimeout(timer);
        committed = true;

        for (let r = first; !r.done; r = await it.next()) {
          const choice = r.value.choices?.[0];
          const delta = choice?.delta;
          if (delta?.content) {
            if (firstTokenMs === null) firstTokenMs = now() - t0;
            yield { type: "token", text: delta.content };
          }
          for (const tc of delta?.tool_calls ?? []) {
            if (firstTokenMs === null) firstTokenMs = now() - t0;
            const i = tc.index ?? calls.size;
            const cur = calls.get(i) ?? { id: tc.id ?? `call_${i}_${t0}`, type: "function" as const, function: { name: "", arguments: "" } };
            if (tc.id) cur.id = tc.id;
            if (tc.function?.name) cur.function.name += tc.function.name;
            if (tc.function?.arguments) cur.function.arguments += tc.function.arguments;
            calls.set(i, cur);
          }
        }
        for (const c of [...calls.entries()].sort((a, b) => a[0] - b[0]).map((e) => e[1])) {
          if (c.function.name) yield { type: "tool_call", call: c };
        }
        yield { type: "done", provider: p.provider, model: p.model, fallbackUsed: attempted > 1, firstTokenMs, totalMs: now() - t0 };
        return;
      } catch (e) {
        clearTimeout(timer);
        if (req.signal?.aborted) return;
        const err = e instanceof ProviderError ? e : new ProviderError(String((e as Error)?.message ?? e));
        if (err.status === 429) await cooldowns.set(p.provider, p.model, new Date(Date.now() + (err.retryAfterMs ?? 60_000)));
        lastErr = err.message;
        if (committed) {
          // Mid-stream failure: we already spoke part of the reply, so stop rather than restart elsewhere.
          yield { type: "done", provider: p.provider, model: p.model, fallbackUsed: attempted > 1, firstTokenMs, totalMs: now() - t0 };
          return;
        }
      } finally {
        req.signal?.removeEventListener("abort", onOuterAbort);
      }
    }
    throw new ProviderError(`All LLM providers failed: ${lastErr}`, 503);
  }

  async function completeJson(req: ChatRequest) {
    let lastErr = "no providers";
    for (const p of opts.providers) {
      if (!p.complete) continue;
      if (await cooldowns.isCooling(p.provider, p.model)) continue;
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 30_000);
      try {
        const text = await p.complete({ ...req, json: true }, ctrl.signal);
        return { text, provider: p.provider, model: p.model };
      } catch (e) {
        const err = e as ProviderError;
        if (err.status === 429) await cooldowns.set(p.provider, p.model, new Date(Date.now() + (err.retryAfterMs ?? 60_000)));
        lastErr = err.message;
      } finally {
        clearTimeout(timer);
      }
    }
    throw new ProviderError(`JSON completion failed: ${lastErr}`, 503);
  }

  return { streamChat, completeJson, providers: opts.providers };
}

/** Providers for live call turns, in fallback order, from env. */
export function liveProvidersFromEnv(): ProviderSpec[] {
  const c = getConfig();
  const list: ProviderSpec[] = [];
  if (c.GROQ_API_KEY) {
    list.push(groqProvider(c.GROQ_API_KEY, c.models.groqPrimary));
    if (c.models.groqAlt && c.models.groqAlt !== c.models.groqPrimary) list.push(groqProvider(c.GROQ_API_KEY, c.models.groqAlt));
  }
  if (c.GEMINI_API_KEY) list.push(geminiProvider(c.GEMINI_API_KEY, c.models.gemini));
  if (c.OPENROUTER_API_KEY) list.push(openrouterProvider(c.OPENROUTER_API_KEY, c.models.openrouter, c.PUBLIC_BASE_URL));
  return list;
}

/** Post-call analysis prefers Gemini (not latency critical), then Groq. */
export function analysisProvidersFromEnv(): ProviderSpec[] {
  const c = getConfig();
  const list: ProviderSpec[] = [];
  if (c.GEMINI_API_KEY) list.push(geminiProvider(c.GEMINI_API_KEY, c.models.geminiAnalysis));
  if (c.GROQ_API_KEY) list.push(groqProvider(c.GROQ_API_KEY, c.models.groqAlt));
  if (c.OPENROUTER_API_KEY) list.push(openrouterProvider(c.OPENROUTER_API_KEY, c.models.openrouter, c.PUBLIC_BASE_URL));
  return list;
}

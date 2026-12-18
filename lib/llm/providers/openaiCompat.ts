import OpenAI from "openai";
import { parseRetryAfter } from "../cooldown";
import { ProviderError, type ChatRequest, type ProviderSpec, type RawChunk } from "../types";

/** Groq, Gemini and OpenRouter all expose OpenAI-compatible chat completions with streaming + tools. */
export function openaiCompatProvider(opts: {
  provider: ProviderSpec["provider"];
  baseURL: string;
  apiKey: string;
  model: string;
  extraHeaders?: Record<string, string>;
}): ProviderSpec {
  const client = new OpenAI({ baseURL: opts.baseURL, apiKey: opts.apiKey, maxRetries: 0, defaultHeaders: opts.extraHeaders });

  const wrap = (e: unknown): ProviderError => {
    if (e instanceof OpenAI.APIError) {
      const h: Record<string, string | null> = {};
      const headers = e.headers as Headers | undefined;
      if (headers && typeof headers.get === "function") {
        for (const k of ["retry-after", "x-ratelimit-reset-requests", "x-ratelimit-reset-tokens", "x-ratelimit-reset"]) h[k] = headers.get(k);
      }
      return new ProviderError(`${opts.provider}: ${e.status} ${e.message}`.slice(0, 300), e.status, e.status === 429 ? parseRetryAfter(h) : undefined);
    }
    if (e instanceof ProviderError) return e;
    return new ProviderError(`${opts.provider}: ${(e as Error)?.message ?? String(e)}`.slice(0, 300));
  };

  const body = (req: ChatRequest) => ({
    model: opts.model,
    messages: req.messages as OpenAI.Chat.Completions.ChatCompletionMessageParam[],
    tools: req.tools?.length ? (req.tools as OpenAI.Chat.Completions.ChatCompletionTool[]) : undefined,
    tool_choice: req.tools?.length ? ("auto" as const) : undefined,
    temperature: req.temperature ?? 0.5,
    max_tokens: req.maxTokens ?? 160,
  });

  return {
    provider: opts.provider,
    model: opts.model,
    async stream(req, signal) {
      try {
        const s = await client.chat.completions.create({ ...body(req), stream: true }, { signal });
        return (async function* () {
          try {
            for await (const c of s) yield c as unknown as RawChunk;
          } catch (e) {
            throw wrap(e);
          }
        })();
      } catch (e) {
        throw wrap(e);
      }
    },
    async complete(req, signal) {
      try {
        const r = await client.chat.completions.create(
          { ...body(req), max_tokens: req.maxTokens ?? 800, response_format: req.json ? { type: "json_object" } : undefined },
          { signal },
        );
        return r.choices[0]?.message?.content ?? "";
      } catch (e) {
        throw wrap(e);
      }
    },
  };
}

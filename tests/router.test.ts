import { describe, expect, it } from "vitest";
import { parseDuration, parseRetryAfter } from "@/lib/llm/cooldown";
import { createRouter } from "@/lib/llm/router";
import { ProviderError, type ProviderSpec, type RawChunk, type StreamEvent } from "@/lib/llm/types";

function okProvider(name: ProviderSpec["provider"], model: string, tokens: string[], toolCall?: { name: string; args: string }): ProviderSpec {
  return {
    provider: name, model,
    async stream() {
      return (async function* () {
        for (const t of tokens) yield { choices: [{ delta: { content: t } }] } as RawChunk;
        if (toolCall) {
          yield { choices: [{ delta: { tool_calls: [{ index: 0, id: "c1", function: { name: toolCall.name, arguments: toolCall.args.slice(0, 5) } }] } }] } as RawChunk;
          yield { choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: toolCall.args.slice(5) } }] } }] } as RawChunk;
        }
      })();
    },
    async complete() { return '{"ok":true}'; },
  };
}
const failing = (name: ProviderSpec["provider"], model: string, status: number, calls: { n: number }): ProviderSpec => ({
  provider: name, model,
  async stream() { calls.n++; throw new ProviderError(`${name} ${status}`, status, 30_000); },
  async complete() { calls.n++; throw new ProviderError(`${name} ${status}`, status, 30_000); },
});
const slow = (model: string): ProviderSpec => ({
  provider: "groq", model,
  async stream(_req, signal) {
    return (async function* () {
      await new Promise((r, rej) => { const t = setTimeout(r, 500); signal.addEventListener("abort", () => { clearTimeout(t); rej(new Error("aborted")); }); });
      yield { choices: [{ delta: { content: "late" } }] } as RawChunk;
    })();
  },
});

async function collect(it: AsyncIterable<StreamEvent>) {
  const out: StreamEvent[] = [];
  for await (const e of it) out.push(e);
  return out;
}

describe("LLM router", () => {
  it("streams tokens and assembles tool calls from deltas", async () => {
    const r = createRouter({ providers: [okProvider("groq", "a", ["Hello", " there"], { name: "verify_identity", args: '{"dob_year":1990,"mobile_last4":"1234"}' })] });
    const ev = await collect(r.streamChat({ messages: [] }));
    expect(ev.filter((e) => e.type === "token").map((e) => (e as { text: string }).text).join("")).toBe("Hello there");
    const tc = ev.find((e) => e.type === "tool_call") as Extract<StreamEvent, { type: "tool_call" }>;
    expect(tc.call.function.name).toBe("verify_identity");
    expect(JSON.parse(tc.call.function.arguments)).toEqual({ dob_year: 1990, mobile_last4: "1234" });
    expect(ev.at(-1)).toMatchObject({ type: "done", provider: "groq", fallbackUsed: false });
  });

  it("falls back on 429 and cools the failing model down", async () => {
    const calls = { n: 0 };
    const r = createRouter({ providers: [failing("groq", "primary", 429, calls), okProvider("gemini", "flash", ["ok"])] });
    const ev = await collect(r.streamChat({ messages: [] }));
    expect(ev.some((e) => e.type === "fallback")).toBe(true);
    expect(ev.at(-1)).toMatchObject({ type: "done", provider: "gemini", fallbackUsed: true });
    await collect(r.streamChat({ messages: [] }));
    expect(calls.n).toBe(1); // second request skipped the cooling model
  });

  it("falls back when the first token is too slow", async () => {
    const r = createRouter({ providers: [slow("slow"), okProvider("gemini", "flash", ["fast"])], firstTokenTimeoutMs: 50 });
    const ev = await collect(r.streamChat({ messages: [] }));
    expect(ev.at(-1)).toMatchObject({ type: "done", provider: "gemini" });
  });

  it("throws when all providers fail", async () => {
    const calls = { n: 0 };
    const r = createRouter({ providers: [failing("groq", "a", 500, calls), failing("openrouter", "b", 503, calls)] });
    await expect(collect(r.streamChat({ messages: [] }))).rejects.toThrow(/All LLM providers failed/);
  });

  it("completeJson falls through providers", async () => {
    const calls = { n: 0 };
    const r = createRouter({ providers: [failing("gemini", "x", 429, calls), okProvider("groq", "y", [])] });
    expect((await r.completeJson({ messages: [] })).provider).toBe("groq");
  });
});

describe("rate-limit header parsing", () => {
  it("parses Groq-style durations and retry-after", () => {
    expect(parseDuration("2m59.56s")).toBeCloseTo(179560);
    expect(parseDuration("7.66s")).toBeCloseTo(7660);
    expect(parseDuration("250ms")).toBe(250);
    expect(parseRetryAfter({ "retry-after": "12" })).toBe(12000);
    expect(parseRetryAfter({ "x-ratelimit-reset-requests": "1m" })).toBe(60000);
    expect(parseRetryAfter({})).toBe(60000);
  });
});

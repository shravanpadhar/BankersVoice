import { createMemoryStore } from "@/lib/db/memoryStore";
import { createRouter } from "@/lib/llm/router";
import type { ChatMessage, ProviderSpec, RawChunk } from "@/lib/llm/types";

export type Step = { text?: string; tools?: { name: string; args: Record<string, unknown> }[] };

/** A fake LLM that returns scripted steps in order and records the messages it saw. */
export function scripted(steps: Step[]) {
  const seen: ChatMessage[][] = [];
  let i = 0;
  const provider: ProviderSpec = {
    provider: "mock", model: "scripted",
    async stream(req) {
      seen.push(req.messages);
      const step = steps[i++] ?? { text: "Okay." };
      return (async function* () {
        if (step.text) for (const w of step.text.split(/(?<= )/)) yield { choices: [{ delta: { content: w } }] } as RawChunk;
        for (let k = 0; k < (step.tools ?? []).length; k++) {
          const t = step.tools![k];
          yield { choices: [{ delta: { tool_calls: [{ index: k, id: `call_${i}_${k}`, function: { name: t.name, arguments: JSON.stringify(t.args) } }] } }] } as RawChunk;
        }
      })();
    },
    async complete() { return "{}"; },
  };
  return { router: createRouter({ providers: [provider] }), seen, used: () => i };
}

export function memStore() {
  return createMemoryStore();
}

export function istDatePlus(days: number): string {
  return new Date(Date.now() + 5.5 * 3600000 + days * 86400000).toISOString().slice(0, 10);
}

import { getStore } from "./db";
import { analysisProvidersFromEnv, createRouter, liveProvidersFromEnv, type LlmRouter } from "./llm/router";

const g = globalThis as unknown as { __bvLive?: LlmRouter; __bvAnalysis?: LlmRouter };

/** Live-turn router (Groq → Groq alt → Gemini → OpenRouter) sharing cool-downs via provider_cooldowns. */
export function getLiveRouter(): LlmRouter {
  if (!g.__bvLive) {
    const store = getStore();
    g.__bvLive = createRouter({
      providers: liveProvidersFromEnv(),
      cooldowns: { get: (p, m) => store.getCooldown(p, m), set: (p, m, u) => store.setCooldown(p, m, u) },
    });
  }
  return g.__bvLive;
}

export function getAnalysisRouter(): LlmRouter {
  if (!g.__bvAnalysis) {
    const store = getStore();
    g.__bvAnalysis = createRouter({
      providers: analysisProvidersFromEnv(),
      cooldowns: { get: (p, m) => store.getCooldown(p, m), set: (p, m, u) => store.setCooldown(p, m, u) },
    });
  }
  return g.__bvAnalysis;
}

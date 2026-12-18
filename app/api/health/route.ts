import { getConfig, hasAnyLlm, voiceAvailable } from "@/lib/config";
import { getStore } from "@/lib/db";
import { json } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET() {
  const cfg = getConfig();
  const store = getStore();
  let db = false;
  try { db = await store.ping(); } catch { db = false; }
  return json({
    ok: true,
    db,
    store: store.kind,
    llm: { groq: !!cfg.GROQ_API_KEY, gemini: !!cfg.GEMINI_API_KEY, openrouter: !!cfg.OPENROUTER_API_KEY, any: hasAnyLlm(cfg) },
    voice: voiceAvailable(cfg),
    turnstile: !!cfg.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
    maxCallSeconds: cfg.MAX_CALL_SECONDS,
  });
}

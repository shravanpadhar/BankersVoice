import { z } from "zod";

/**
 * Env is validated lazily per feature so the site (Text Mode, dashboard) still runs when
 * optional integrations such as Twilio are not configured. Each `require*` helper throws a clear
 * error naming the missing variables. No secret ever uses the NEXT_PUBLIC_ prefix.
 */
const bool = z
  .string()
  .optional()
  .transform((v) => v === "true" || v === "1");
const int = (d: number) =>
  z
    .string()
    .optional()
    .transform((v) => (v && /^\d+$/.test(v) ? parseInt(v, 10) : d));
const str = z
  .string()
  .optional()
  .transform((v) => (v && v.trim() ? v.trim() : undefined));

const schema = z.object({
  PUBLIC_BASE_URL: str,
  DATABASE_URL: str,
  GROQ_API_KEY: str,
  GROQ_MODEL_PRIMARY: str,
  GROQ_MODEL_ALT: str,
  GEMINI_API_KEY: str,
  GEMINI_MODEL: str,
  GEMINI_ANALYSIS_MODEL: str,
  OPENROUTER_API_KEY: str,
  OPENROUTER_MODEL: str,
  TWILIO_ACCOUNT_SID: str,
  TWILIO_AUTH_TOKEN: str,
  TWILIO_API_KEY_SID: str,
  TWILIO_API_KEY_SECRET: str,
  TWILIO_TWIML_APP_SID: str,
  TWILIO_PHONE_NUMBER: str,
  ALLOWED_DIAL_NUMBERS: str,
  SESSION_SIGNING_SECRET: str,
  ADMIN_PASSCODE: str,
  IP_HASH_SALT: str,
  EVAL_TOKEN: str,
  DAILY_CALL_LIMIT: int(30),
  PER_IP_DAILY_CALLS: int(3),
  MAX_CALL_SECONDS: int(270),
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: str,
  TURNSTILE_SECRET_KEY: str,
  VOICE_ENABLED: bool,
  RELAY_WS_URL: str,
});

export type AppConfig = z.infer<typeof schema> & {
  models: { groqPrimary: string; groqAlt: string; gemini: string; geminiAnalysis: string; openrouter: string };
  allowedDialNumbers: string[];
};

// Defaults: verify against provider model lists before go-live (see docs/LIMITS.md).
export const DEFAULT_MODELS = {
  groqPrimary: "openai/gpt-oss-20b",
  groqAlt: "openai/gpt-oss-120b",
  gemini: "gemini-2.5-flash-lite",
  geminiAnalysis: "gemini-2.5-flash",
  openrouter: "meta-llama/llama-3.3-70b-instruct:free",
};

let cached: AppConfig | null = null;

export function getConfig(env: Record<string, string | undefined> = process.env): AppConfig {
  if (cached && env === process.env) return cached;
  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    throw new Error("Invalid environment: " + parsed.error.issues.map((i) => i.path.join(".")).join(", "));
  }
  const c = parsed.data;
  const cfg: AppConfig = {
    ...c,
    models: {
      groqPrimary: c.GROQ_MODEL_PRIMARY ?? DEFAULT_MODELS.groqPrimary,
      groqAlt: c.GROQ_MODEL_ALT ?? DEFAULT_MODELS.groqAlt,
      gemini: c.GEMINI_MODEL ?? DEFAULT_MODELS.gemini,
      geminiAnalysis: c.GEMINI_ANALYSIS_MODEL ?? c.GEMINI_MODEL ?? DEFAULT_MODELS.geminiAnalysis,
      openrouter: c.OPENROUTER_MODEL ?? DEFAULT_MODELS.openrouter,
    },
    allowedDialNumbers: (c.ALLOWED_DIAL_NUMBERS ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
  };
  if (env === process.env) cached = cfg;
  return cfg;
}

export function missing(cfg: AppConfig, keys: (keyof AppConfig)[]): string[] {
  return keys.filter((k) => !cfg[k]) as string[];
}

function requireKeys(keys: (keyof AppConfig)[], feature: string): AppConfig {
  const cfg = getConfig();
  const m = missing(cfg, keys);
  if (m.length) throw new Error(`${feature} is not configured. Missing env: ${m.join(", ")}`);
  return cfg;
}

export const TWILIO_KEYS: (keyof AppConfig)[] = [
  "PUBLIC_BASE_URL",
  "TWILIO_ACCOUNT_SID",
  "TWILIO_AUTH_TOKEN",
  "TWILIO_API_KEY_SID",
  "TWILIO_API_KEY_SECRET",
  "TWILIO_TWIML_APP_SID",
  "SESSION_SIGNING_SECRET",
];

export const requireTwilio = () => requireKeys(TWILIO_KEYS, "Voice (Twilio)");

/** Voice works only when the kill switch is on AND all Twilio keys exist. */
export function voiceAvailable(cfg = getConfig()): boolean {
  return !!cfg.VOICE_ENABLED && missing(cfg, TWILIO_KEYS).length === 0;
}

export function hasAnyLlm(cfg = getConfig()): boolean {
  return !!(cfg.GROQ_API_KEY || cfg.GEMINI_API_KEY || cfg.OPENROUTER_API_KEY);
}

/** Dev fallback so signing works locally; production must set SESSION_SIGNING_SECRET. */
export function signingSecret(cfg = getConfig()): string {
  if (cfg.SESSION_SIGNING_SECRET) return cfg.SESSION_SIGNING_SECRET;
  if (process.env.NODE_ENV === "production") throw new Error("SESSION_SIGNING_SECRET is required in production");
  return "dev-only-insecure-secret";
}

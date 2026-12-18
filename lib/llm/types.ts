export type Role = "system" | "user" | "assistant" | "tool";

export interface ToolCall {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
}

export interface ChatMessage {
  role: Role;
  content: string | null;
  tool_calls?: ToolCall[];
  tool_call_id?: string;
  name?: string;
}

export interface ToolDef {
  type: "function";
  function: { name: string; description: string; parameters: Record<string, unknown> };
}

export interface ChatRequest {
  messages: ChatMessage[];
  tools?: ToolDef[];
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
}

/** Minimal chunk shape shared by all OpenAI-compatible providers. */
export interface RawChunk {
  choices?: {
    delta?: {
      content?: string | null;
      tool_calls?: { index?: number; id?: string; function?: { name?: string; arguments?: string } }[];
    };
    finish_reason?: string | null;
  }[];
}

export type StreamEvent =
  | { type: "token"; text: string }
  | { type: "tool_call"; call: ToolCall }
  | { type: "fallback"; from: string; to: string; reason: string }
  | { type: "done"; provider: string; model: string; fallbackUsed: boolean; firstTokenMs: number | null; totalMs: number };

export interface ProviderSpec {
  provider: "groq" | "gemini" | "openrouter" | "mock";
  model: string;
  stream: (req: ChatRequest, signal: AbortSignal) => Promise<AsyncIterable<RawChunk>>;
  complete?: (req: ChatRequest & { json?: boolean }, signal: AbortSignal) => Promise<string>;
}

export class ProviderError extends Error {
  constructor(message: string, public status?: number, public retryAfterMs?: number) {
    super(message);
  }
}

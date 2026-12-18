import { openaiCompatProvider } from "./openaiCompat";
// Gemini's OpenAI-compatible endpoint supports streaming, tools and JSON mode.
export const geminiProvider = (apiKey: string, model: string) =>
  openaiCompatProvider({ provider: "gemini", baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/", apiKey, model });

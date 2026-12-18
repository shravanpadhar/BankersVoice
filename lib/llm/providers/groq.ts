import { openaiCompatProvider } from "./openaiCompat";
export const groqProvider = (apiKey: string, model: string) =>
  openaiCompatProvider({ provider: "groq", baseURL: "https://api.groq.com/openai/v1", apiKey, model });

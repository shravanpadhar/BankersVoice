import { openaiCompatProvider } from "./openaiCompat";
export const openrouterProvider = (apiKey: string, model: string, referer?: string) =>
  openaiCompatProvider({
    provider: "openrouter", baseURL: "https://openrouter.ai/api/v1", apiKey, model,
    extraHeaders: { "HTTP-Referer": referer ?? "https://bankersvoice.vercel.app", "X-Title": "BankersVoice" },
  });

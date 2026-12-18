import { z } from "zod";
import { DISPOSITIONS } from "../types";

export const POSTCALL_SYSTEM = `You are a call-quality analyst for a bank's AI voice agents. You receive a call transcript and a tool log.
Return ONLY a JSON object with these keys:
{"summary": string (max 3 sentences),
 "sentiment": "pos" | "neu" | "neg" (customer's overall sentiment),
 "disposition": one of ${DISPOSITIONS.map((d) => `"${d}"`).join(", ")},
 "next_action": string (one sentence),
 "persona_consistency": integer 1-5 (did the agent stay in its persona's tone and role?),
 "compliance_issues": [{"turn": integer, "rule": string, "severity": "soft" | "hard"}]}
Hard issues: asking for OTP/PIN/CVV/password, threats, abuse, mentioning family/employer/police, discussing amounts before identity verification.
Soft issues: replies over 40 words, multiple questions at once, robotic or off-persona tone. Only report issues by the AGENT, not the customer.`;

export const postcallSchema = z.object({
  summary: z.string().max(1200),
  sentiment: z.enum(["pos", "neu", "neg"]),
  disposition: z.enum(DISPOSITIONS as [string, ...string[]]),
  next_action: z.string().max(600).default(""),
  persona_consistency: z.coerce.number().min(1).max(5),
  compliance_issues: z
    .array(z.object({ turn: z.coerce.number().int(), rule: z.string(), severity: z.enum(["soft", "hard"]) }))
    .default([]),
});
export type PostcallResult = z.infer<typeof postcallSchema>;

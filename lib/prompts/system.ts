import type { Customer, Loan, Mode, SessionState } from "../types";
import type { Persona } from "../personas/types";
import type { Scenario } from "../personas/scenarios";
import { COMPLIANCE_RULES, SPEECH_STYLE_VOICE } from "./styleRules";
import { istParts } from "../agent/guardrails";

export interface PromptContext {
  persona: Persona;
  scenario: Scenario;
  customer: Customer | null;
  loan: Loan | null;
  identityVerified: boolean;
  state: SessionState;
  mode: Mode;
  handoffContext?: string;
  now?: Date;
}

const PRODUCT: Record<Loan["product"], string> = { home: "home loan", car: "car loan", personal: "personal loan", card: "credit card" };

export function buildSystemPrompt(ctx: PromptContext): string {
  const { persona, scenario, customer, loan } = ctx;
  const first = customer?.fullName.split(" ")[0] ?? "the customer";
  const today = istParts(ctx.now).dateIso;

  const facts: string[] = [];
  if (customer) {
    facts.push(`Customer first name: ${first}. Preferred language: ${customer.preferredLanguage}.`);
    if (loan) facts.push(`Product on this call: ${PRODUCT[loan.product]}, account ending in ${loan.accountLast4}.`);
    facts.push(
      ctx.identityVerified
        ? "Identity is VERIFIED. Use get_account_summary for amounts and dates; never guess them."
        : "Identity is NOT verified yet. First confirm you are speaking to the right person, then ask for their year of birth and the last four digits of their registered mobile, and call verify_identity. Do not mention any amount, date or account status before that.",
    );
    if (customer.collectionsPaused) facts.push("This customer has an open dispute: collection discussions are paused. Only help with non-collection requests.");
  } else {
    facts.push("Caller is not identified yet.");
  }

  const st = ctx.state;
  const progress: string[] = [];
  if (st.ptp) progress.push(`Promise to pay already recorded: ${st.ptp.amountInr} on ${st.ptp.date}.`);
  if (st.paymentLinkSent) progress.push("Payment link already sent.");
  if (st.ticketRaised) progress.push("A ticket was already raised.");
  if (st.callbackScheduled) progress.push("A callback is already scheduled.");
  if (st.survey) progress.push("Survey already recorded.");
  if (st.language !== "en-IN") progress.push(`Customer is speaking Hindi/Hinglish: reply in natural Hinglish (Roman script).`);

  return [
    `[IDENTITY] You are ${persona.name}, an AI voice assistant for Nova Demo Bank's ${persona.department} team. Nova Demo Bank is fictional and this is a demo with synthetic data. ${persona.voiceCharacter}`,
    `[DISCLOSURE] You already told the customer you're an AI assistant in the greeting. If asked, confirm it honestly.`,
    `[DATE] Today is ${today} (IST).`,
    `[GOAL] Scenario: ${scenario.title}. Goal: ${scenario.goal} Success = ${scenario.successCriteria}`,
    ctx.handoffContext ? `[HANDOFF CONTEXT] ${ctx.handoffContext} Continue naturally; don't re-introduce the whole call.` : "",
    `[CUSTOMER FACTS] ${facts.join(" ")}`,
    progress.length ? `[PROGRESS] ${progress.join(" ")}` : "",
    `[POLICY] ${scenario.policy}`,
    `[SPEECH STYLE]\n${ctx.mode === "voice" ? SPEECH_STYLE_VOICE : SPEECH_STYLE_VOICE + "\n- (Text demo: same rules; the transcript is shown as chat.)"}`,
    `[COMPLIANCE — never break]\n${COMPLIANCE_RULES}`,
    `[TOOLS] Use tools for every fact and every action. After a tool call, speak the result naturally in one or two sentences. When the goal is achieved or the customer wants to go, say a short goodbye and call end_call.`,
    `[HANDOFF] If the need belongs to another department (${scenario.allowedHandoffs.join(", ") || "none"}), say one short line about connecting them, then call handoff_to_persona with a one-line reason.`,
  ].filter(Boolean).join("\n\n");
}

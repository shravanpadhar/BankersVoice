import type { Store } from "../db/store";
import type { LlmRouter } from "../llm/router";
import { POSTCALL_SYSTEM, postcallSchema, type PostcallResult } from "../prompts/postcall";
import type { CallOutcome, Disposition, Turn } from "../types";

function transcript(turns: Turn[]): string {
  return turns.map((t) => {
    if (t.role === "tool") return `[${t.idx}] TOOL ${t.toolName}(${JSON.stringify(t.toolArgs ?? {})}) → ${JSON.stringify(t.toolResult ?? {}).slice(0, 300)}`;
    if (t.role === "system") return `[${t.idx}] SYSTEM ${t.text}`;
    return `[${t.idx}] ${t.role === "user" ? "CUSTOMER" : `AGENT(${t.personaId})`}: ${t.text}`;
  }).join("\n");
}

/** Deterministic fallback when no LLM is available: derive outcome from tool log and state. */
export function heuristicOutcome(sessionId: string, turns: Turn[], state: { ptp?: { date: string; amountInr: number }; survey?: { csat?: number; nps?: number }; endPending?: { disposition: string; summary: string } }): CallOutcome {
  const tools = turns.filter((t) => t.role === "tool");
  const has = (n: string) => tools.some((t) => t.toolName === n && (t.toolResult as { error?: string })?.error === undefined);
  let disposition: Disposition = (state.endPending?.disposition as Disposition) ?? "other";
  if (state.ptp) disposition = "ptp";
  else if (state.survey) disposition = "survey_done";
  else if (tools.some((t) => t.toolName === "raise_ticket" && (t.toolResult as { type?: string })?.type === "dispute")) disposition = "dispute";
  else if (has("schedule_callback") && disposition === "other") disposition = "callback";
  const userText = turns.filter((t) => t.role === "user").map((t) => t.text.toLowerCase()).join(" ");
  const neg = /(angry|worst|stop calling|harass|useless|bakwas|pareshan|why are you)/.test(userText);
  const pos = /(thank|thanks|great|helpful|dhanyavaad|shukriya|good)/.test(userText);
  return {
    sessionId, disposition,
    ptpDate: state.ptp?.date ?? null, ptpAmountInr: state.ptp?.amountInr ?? null,
    csat: state.survey?.csat ?? null, nps: state.survey?.nps ?? null,
    sentiment: neg ? "neg" : pos ? "pos" : "neu",
    summary: state.endPending?.summary || `Call with ${turns.filter((t) => t.role === "user").length} customer turns; disposition ${disposition}.`,
    nextAction: disposition === "ptp" ? `Check payment on ${state.ptp?.date}` : disposition === "callback" ? "Make the scheduled callback" : "",
    personaConsistency: null,
  };
}

export async function analyseSession(store: Store, router: LlmRouter | null, sessionId: string): Promise<CallOutcome> {
  const session = await store.getSession(sessionId);
  if (!session) throw new Error("session not found");
  const turns = await store.listTurns(sessionId);
  const base = heuristicOutcome(sessionId, turns, session.state);
  let outcome = base;

  if (router && router.providers.length && turns.some((t) => t.role === "user")) {
    let parsed: PostcallResult | null = null;
    for (let attempt = 0; attempt < 2 && !parsed; attempt++) {
      try {
        const { text } = await router.completeJson({
          messages: [{ role: "system", content: POSTCALL_SYSTEM }, { role: "user", content: transcript(turns).slice(0, 24000) }],
          temperature: 0.1, maxTokens: 700,
        });
        const json = JSON.parse(text.replace(/^```(?:json)?|```$/g, "").trim());
        const r = postcallSchema.safeParse(json);
        if (r.success) parsed = r.data;
      } catch { /* retry once */ }
    }
    if (parsed) {
      outcome = {
        ...base,
        // Tool facts win over the model's guess for ptp / survey.
        disposition: base.disposition === "ptp" || base.disposition === "survey_done" ? base.disposition : (parsed.disposition as Disposition),
        sentiment: parsed.sentiment, summary: parsed.summary, nextAction: parsed.next_action || base.nextAction,
        personaConsistency: parsed.persona_consistency,
      };
      for (const i of parsed.compliance_issues) {
        await store.addFlag({ sessionId, turnIdx: i.turn, rule: i.rule.slice(0, 80), severity: i.severity, source: "analysis", detail: "Post-call analysis" });
      }
    } else {
      outcome = { ...base, summary: "analysis_failed" };
    }
  }
  await store.upsertOutcome(outcome);
  return outcome;
}

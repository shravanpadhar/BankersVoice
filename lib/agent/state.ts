import type { Store } from "../db/store";
import { getPersona } from "../personas";
import type { Persona } from "../personas/types";
import { getScenario, type Scenario } from "../personas/scenarios";
import type { CallSession, Customer, Loan, Turn } from "../types";
import type { ChatMessage } from "../llm/types";

export interface LoadedSession {
  session: CallSession;
  customer: Customer | null;
  loan: Loan | null;
  persona: Persona;
  scenario: Scenario;
  turns: Turn[];
}

export async function loadSession(store: Store, id: string): Promise<LoadedSession | null> {
  const session = await store.getSession(id);
  if (!session) return null;
  const [customer, loan, turns] = await Promise.all([
    session.customerId ? store.getCustomer(session.customerId) : Promise.resolve(null),
    session.customerId ? store.getLoanForCustomer(session.customerId) : Promise.resolve(null),
    store.listTurns(id),
  ]);
  return { session, customer, loan, persona: getPersona(session.personaId), scenario: getScenario(session.scenarioId), turns };
}

/** Rebuilds OpenAI-style history from stored turns (last N to bound tokens). */
export function turnsToMessages(turns: Turn[], max = 40): ChatMessage[] {
  const msgs: ChatMessage[] = [];
  for (const t of turns.slice(-max)) {
    if (t.role === "user") msgs.push({ role: "user", content: t.text });
    else if (t.role === "assistant" && t.text.trim()) msgs.push({ role: "assistant", content: t.text });
    else if (t.role === "tool" && t.toolName && t.toolCallId) {
      msgs.push({ role: "assistant", content: null, tool_calls: [{ id: t.toolCallId, type: "function", function: { name: t.toolName, arguments: JSON.stringify(t.toolArgs ?? {}) } }] });
      msgs.push({ role: "tool", tool_call_id: t.toolCallId, content: JSON.stringify(t.toolResult ?? {}) });
    } else if (t.role === "system" && t.text) msgs.push({ role: "user", content: `[System note: ${t.text}]` });
  }
  // A history must not start with a tool message.
  while (msgs.length && msgs[0].role === "tool") msgs.shift();
  return msgs;
}

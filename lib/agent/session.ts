import type { Store } from "../db/store";
import { getPersona } from "../personas";
import { getScenario } from "../personas/scenarios";
import type { CallSession, Mode } from "../types";

export class SessionError extends Error {
  constructor(message: string, public code: "bad_scenario" | "bad_customer" | "not_eligible" | "collections_paused") {
    super(message);
  }
}

/** Creates a session + greeting turn. Enforces eligibility and the open-dispute block for collections. */
export async function createCallSession(store: Store, args: {
  mode: Mode; scenarioId: string; customerId: string | null; ipHash?: string | null; twilioCallSid?: string | null;
}): Promise<{ session: CallSession; greeting: string }> {
  let scenario;
  try { scenario = getScenario(args.scenarioId); } catch { throw new SessionError("Unknown scenario", "bad_scenario"); }
  const persona = getPersona(scenario.personaId);
  let first = "there";
  let language: CallSession["state"]["language"] = "en-IN";

  if (args.customerId) {
    const [c, l] = await Promise.all([store.getCustomer(args.customerId), store.getLoanForCustomer(args.customerId)]);
    if (!c || !l) throw new SessionError("Unknown customer", "bad_customer");
    if (scenario.direction === "outbound" && !scenario.eligible(c, l)) throw new SessionError("Customer is not eligible for this scenario", "not_eligible");
    if (scenario.collections && (c.collectionsPaused || (await store.hasOpenDispute(c.id)))) {
      throw new SessionError("Collection calls are paused for this customer (open dispute)", "collections_paused");
    }
    first = c.fullName.split(" ")[0];
    if (c.preferredLanguage === "hi-IN") language = "multi";
  } else if (scenario.direction === "outbound") {
    throw new SessionError("Outbound scenarios need a customer", "bad_customer");
  }

  const session = await store.createSession({
    mode: args.mode, scenarioId: scenario.id, personaId: persona.id, customerId: args.customerId,
    callerIpHash: args.ipHash ?? null, twilioCallSid: args.twilioCallSid ?? null, state: { language },
  });
  const greeting = persona.greeting(first, "");
  await store.addTurn({ sessionId: session.id, idx: 0, role: "assistant", personaId: persona.id, text: greeting });
  return { session, greeting };
}

/** Marks a session finished (idempotent). */
export async function finaliseSession(store: Store, s: CallSession, endReason: string, durationS?: number) {
  if (s.endedAt) return;
  const ended = new Date();
  await store.updateSession(s.id, {
    endedAt: ended.toISOString(),
    durationS: durationS ?? Math.round((ended.getTime() - new Date(s.startedAt).getTime()) / 1000),
    endReason,
    state: { ...s.state, ended: true },
  });
}

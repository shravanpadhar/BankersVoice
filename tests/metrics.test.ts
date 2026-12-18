import { describe, expect, it } from "vitest";
import { computeMetrics, percentile } from "@/lib/analytics/metrics";
import type { CallSession } from "@/lib/types";

const sess = (id: string, chain: CallSession["handoffChain"], verified: boolean, dur: number): CallSession => ({
  id, twilioCallSid: null, mode: "text", scenarioId: "emi_overdue", personaId: chain.at(-1)!, customerId: "c", startedAt: "2027-01-05T05:00:00Z",
  endedAt: "2027-01-05T05:02:00Z", durationS: dur, endReason: "x", handoffChain: chain, callerIpHash: null, identityVerified: verified, languageFinal: null,
  state: { verifyAttempts: 0, language: "en-IN" },
});

describe("metrics", () => {
  it("computes percentiles", () => {
    expect(percentile([100, 200, 300, 400], 50)).toBe(200);
    expect(percentile([100, 200, 300, 400], 95)).toBe(400);
    expect(percentile([], 50)).toBeNull();
  });
  it("computes KPIs from rows", () => {
    const m = computeMetrics({
      sessions: [sess("a", ["arjun"], true, 100), sess("b", ["arjun", "rao"], false, 200), sess("c", ["meera"], true, 60)],
      outcomes: [
        { sessionId: "a", disposition: "ptp", ptpDate: "2027-01-10", ptpAmountInr: 5000, csat: null, nps: null, sentiment: "neu", summary: "", nextAction: "", personaConsistency: 4.5 },
        { sessionId: "c", disposition: "survey_done", ptpDate: null, ptpAmountInr: null, csat: 4, nps: 9, sentiment: "pos", summary: "", nextAction: "", personaConsistency: 5 },
      ],
      assistantTurns: [
        { sessionId: "a", personaId: "arjun", tFirstTokenMs: 400, tTotalMs: 900, fallbackUsed: false, model: "groq/x", createdAt: "2027-01-05T05:00:10Z" },
        { sessionId: "a", personaId: "arjun", tFirstTokenMs: 900, tTotalMs: 1500, fallbackUsed: true, model: "gemini/y", createdAt: "2027-01-05T05:00:20Z" },
      ],
      flags: [{ sessionId: "b", turnIdx: 1, rule: "long_reply", severity: "soft", source: "agent", detail: "" }, { sessionId: "b", turnIdx: 1, rule: "customer_shared_secret", severity: "soft", source: "customer", detail: "" }],
    });
    expect(m.kpis.calls).toBe(3);
    expect(m.kpis.rightPartyContactPct).toBe(66.7);
    expect(m.kpis.promiseToPayPct).toBe(50);
    expect(m.kpis.avgHandleTimeS).toBe(120);
    expect(m.kpis.csatAvg).toBe(4);
    expect(m.kpis.hardFlags).toBe(0);
    expect(m.kpis.softFlags).toBe(1);
    expect(m.kpis.firstTokenP50Ms).toBe(400);
    expect(m.kpis.fallbackPct).toBe(50);
    expect(m.latencyByDay).toHaveLength(1);
  });
});

import type { MetricsRows } from "../db/store";
import { PERSONAS } from "../personas";
import type { PersonaId } from "../types";

export function percentile(values: number[], p: number): number | null {
  const v = values.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  const idx = Math.min(v.length - 1, Math.max(0, Math.ceil((p / 100) * v.length) - 1));
  return v[idx];
}

const pct = (num: number, den: number) => (den ? Math.round((num / den) * 1000) / 10 : null);
const avg = (v: number[]) => (v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : null);

export interface Metrics {
  kpis: {
    calls: number; voiceCalls: number; textSessions: number;
    rightPartyContactPct: number | null; promiseToPayPct: number | null; avgHandleTimeS: number | null;
    csatAvg: number | null; npsAvg: number | null; hardFlags: number; softFlags: number;
    firstTokenP50Ms: number | null; firstTokenP95Ms: number | null; fallbackPct: number | null;
    personaConsistencyAvg: number | null;
  };
  outcomesByPersona: Array<{ persona: string; personaId: PersonaId } & Record<string, number | string>>;
  latencyByDay: { day: string; p50: number | null; p95: number | null; turns: number }[];
  sentiment: { name: string; value: number }[];
  funnel: { stage: string; value: number }[];
  dispositions: { name: string; value: number }[];
}

export function computeMetrics(rows: MetricsRows): Metrics {
  const { sessions, outcomes, assistantTurns, flags } = rows;
  const outBy = new Map(outcomes.map((o) => [o.sessionId, o]));
  const withCustomer = sessions.filter((s) => s.customerId);
  const rpc = withCustomer.filter((s) => s.identityVerified);
  const collections = sessions.filter((s) => s.handoffChain.includes("arjun"));
  const ptp = collections.filter((s) => outBy.get(s.id)?.disposition === "ptp");
  const durations = sessions.map((s) => s.durationS).filter((d): d is number => typeof d === "number" && d > 0);
  const csat = outcomes.map((o) => o.csat).filter((x): x is number => x != null);
  const nps = outcomes.map((o) => o.nps).filter((x): x is number => x != null);
  const ft = assistantTurns.map((t) => t.tFirstTokenMs).filter((x): x is number => typeof x === "number");
  const modelTurns = assistantTurns.filter((t) => t.model);
  const consistency = outcomes.map((o) => o.personaConsistency).filter((x): x is number => x != null);
  const agentFlags = flags.filter((f) => f.source !== "customer");

  const personaIds: PersonaId[] = ["greeter", "priya", "arjun", "meera", "rao"];
  const dispNames = ["ptp", "paid", "callback", "dispute", "refused", "survey_done", "closure_confirmed", "no_contact", "system_unavailable", "other"];
  const outcomesByPersona = personaIds.map((pid) => {
    const row: { persona: string; personaId: PersonaId } & Record<string, number | string> = { persona: PERSONAS[pid].name, personaId: pid };
    for (const d of dispNames) row[d] = 0;
    for (const s of sessions) {
      if (s.handoffChain[s.handoffChain.length - 1] !== pid) continue;
      const d = outBy.get(s.id)?.disposition ?? "other";
      row[d] = (row[d] as number) + 1;
    }
    return row;
  }).filter((r) => dispNames.some((d) => (r[d] as number) > 0));

  const byDay = new Map<string, number[]>();
  for (const t of assistantTurns) {
    if (typeof t.tFirstTokenMs !== "number" || !t.createdAt) continue;
    const day = t.createdAt.slice(0, 10);
    byDay.set(day, [...(byDay.get(day) ?? []), t.tFirstTokenMs]);
  }
  const latencyByDay = [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b))
    .map(([day, v]) => ({ day, p50: percentile(v, 50), p95: percentile(v, 95), turns: v.length }));

  const sentiment = (["pos", "neu", "neg"] as const).map((k) => ({
    name: k === "pos" ? "Positive" : k === "neu" ? "Neutral" : "Negative",
    value: outcomes.filter((o) => o.sentiment === k).length,
  }));

  const resolved = outcomes.filter((o) => ["ptp", "paid", "survey_done", "closure_confirmed", "callback"].includes(o.disposition)).length;
  const funnel = [
    { stage: "Calls", value: sessions.length },
    { stage: "Right party (verified)", value: rpc.length },
    { stage: "Engaged (≥2 customer turns)", value: sessions.filter((s) => outBy.has(s.id) || s.identityVerified).length },
    { stage: "Resolved / committed", value: resolved },
  ];
  const dispositions = dispNames.map((d) => ({ name: d, value: outcomes.filter((o) => o.disposition === d).length })).filter((d) => d.value);

  return {
    kpis: {
      calls: sessions.length,
      voiceCalls: sessions.filter((s) => s.mode === "voice").length,
      textSessions: sessions.filter((s) => s.mode === "text").length,
      rightPartyContactPct: pct(rpc.length, withCustomer.length),
      promiseToPayPct: pct(ptp.length, collections.length),
      avgHandleTimeS: avg(durations),
      csatAvg: avg(csat),
      npsAvg: avg(nps),
      hardFlags: agentFlags.filter((f) => f.severity === "hard").length,
      softFlags: agentFlags.filter((f) => f.severity === "soft").length,
      firstTokenP50Ms: percentile(ft, 50),
      firstTokenP95Ms: percentile(ft, 95),
      fallbackPct: pct(modelTurns.filter((t) => t.fallbackUsed).length, modelTurns.length),
      personaConsistencyAvg: avg(consistency),
    },
    outcomesByPersona, latencyByDay, sentiment, funnel, dispositions,
  };
}

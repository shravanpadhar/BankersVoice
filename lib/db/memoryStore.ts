import { randomUUID } from "node:crypto";
import type { CallOutcome, CallSession, ComplianceFlag, Customer, Loan, Turn } from "../types";
import { generatePortfolio } from "./seedData";
import { defaultState, type Callback, type PaymentLink, type Promise2Pay, type SessionListItem, type Store, type Ticket } from "./store";

/** In-memory store for local dev and tests. Data is lost when the process restarts. */
export function createMemoryStore(): Store {
  const { customers, loans } = generatePortfolio();
  const cust = new Map<string, Customer>(customers.map((c) => [c.id, c]));
  const loanByCust = new Map<string, Loan>(loans.map((l) => [l.customerId, l]));
  const sessions = new Map<string, CallSession>();
  const turns: Turn[] = [];
  const flags: ComplianceFlag[] = [];
  const tickets: Ticket[] = [];
  const links: PaymentLink[] = [];
  const promises: Promise2Pay[] = [];
  const callbacks: Callback[] = [];
  const outcomes = new Map<string, CallOutcome>();
  const usage = new Map<string, { calls: number; textSessions: number }>();
  const cooldowns = new Map<string, Date>();
  let seq = 1;
  const now = () => new Date().toISOString();

  const store: Store = {
    kind: "memory",
    async listCustomers() {
      return customers.map((c) => ({ customer: cust.get(c.id)!, loan: loanByCust.get(c.id)! }));
    },
    async getCustomer(id) { return cust.get(id) ?? null; },
    async getLoanForCustomer(id) { return loanByCust.get(id) ?? null; },
    async setCollectionsPaused(id, paused) { const c = cust.get(id); if (c) c.collectionsPaused = paused; },

    async createSession(s) {
      const row: CallSession = {
        id: randomUUID(), twilioCallSid: s.twilioCallSid ?? null, mode: s.mode, scenarioId: s.scenarioId, personaId: s.personaId,
        customerId: s.customerId, startedAt: now(), endedAt: null, durationS: null, endReason: null,
        handoffChain: s.handoffChain ?? [s.personaId], callerIpHash: s.callerIpHash ?? null, identityVerified: false,
        languageFinal: null, state: defaultState(s.state),
      };
      sessions.set(row.id, row);
      return structuredClone(row);
    },
    async getSession(id) { const s = sessions.get(id); return s ? structuredClone(s) : null; },
    async getSessionByCallSid(sid) {
      for (const s of sessions.values()) if (s.twilioCallSid === sid) return structuredClone(s);
      return null;
    },
    async updateSession(id, patch) { const s = sessions.get(id); if (s) Object.assign(s, structuredClone(patch)); },

    async addTurn(t) {
      const idx = t.idx ?? turns.filter((x) => x.sessionId === t.sessionId).length;
      const row: Turn = { ...t, idx, id: seq++, createdAt: now() };
      turns.push(row);
      return row;
    },
    async listTurns(sessionId) { return turns.filter((t) => t.sessionId === sessionId).sort((a, b) => a.idx - b.idx); },
    async addFlag(f) { flags.push({ ...f, id: seq++ }); },
    async listFlags(sessionId) { return flags.filter((f) => f.sessionId === sessionId); },
    async addTicket(t) { const r = { ...t, id: seq++, createdAt: now() }; tickets.push(r); return r; },
    async addPaymentLink(p) { const r = { ...p, id: seq++, createdAt: now() }; links.push(r); return r; },
    async addPromise(p) { const r = { ...p, id: seq++, createdAt: now() }; promises.push(r); return r; },
    async addCallback(c) { const r = { ...c, id: seq++, createdAt: now() }; callbacks.push(r); return r; },
    async sessionArtifacts(id) {
      return {
        tickets: tickets.filter((t) => t.sessionId === id), paymentLinks: links.filter((t) => t.sessionId === id),
        promises: promises.filter((t) => t.sessionId === id), callbacks: callbacks.filter((t) => t.sessionId === id),
      };
    },
    async hasOpenDispute(customerId) {
      return tickets.some((t) => t.customerId === customerId && t.type === "dispute" && t.status === "open");
    },
    async upsertOutcome(o) { outcomes.set(o.sessionId, o); },
    async getOutcome(id) { return outcomes.get(id) ?? null; },
    async listSessions(q) {
      let all = [...sessions.values()].sort((a, b) => b.startedAt.localeCompare(a.startedAt));
      if (q.personaId) all = all.filter((s) => s.handoffChain.includes(q.personaId as never));
      if (q.mode) all = all.filter((s) => s.mode === q.mode);
      if (q.search) {
        const n = q.search.toLowerCase();
        all = all.filter((s) => s.scenarioId.includes(n) || (cust.get(s.customerId ?? "")?.fullName.toLowerCase().includes(n) ?? false));
      }
      const items: SessionListItem[] = all.slice(q.offset, q.offset + q.limit).map((s) => ({
        ...structuredClone(s),
        outcome: outcomes.get(s.id) ?? null,
        hardFlags: flags.filter((f) => f.sessionId === s.id && f.severity === "hard").length,
        softFlags: flags.filter((f) => f.sessionId === s.id && f.severity === "soft").length,
        customerName: cust.get(s.customerId ?? "")?.fullName ?? null,
      }));
      return { items, total: all.length };
    },
    async metricsRows(since) {
      const ss = [...sessions.values()].filter((s) => new Date(s.startedAt) >= since);
      const ids = new Set(ss.map((s) => s.id));
      return {
        sessions: structuredClone(ss),
        outcomes: [...outcomes.values()].filter((o) => ids.has(o.sessionId)),
        assistantTurns: turns.filter((t) => ids.has(t.sessionId) && t.role === "assistant"),
        flags: flags.filter((f) => ids.has(f.sessionId)),
      };
    },
    async incrementUsage(ip, day, kind) {
      const k = `${ip}|${day}`;
      const u = usage.get(k) ?? { calls: 0, textSessions: 0 };
      u[kind] += 1;
      usage.set(k, u);
      return u[kind];
    },
    async getUsage(ip, day) { return usage.get(`${ip}|${day}`) ?? { calls: 0, textSessions: 0 }; },
    async totalCallsOn(day) {
      let n = 0;
      for (const [k, v] of usage) if (k.endsWith(`|${day}`)) n += v.calls;
      return n;
    },
    async getCooldown(p, m) { return cooldowns.get(`${p}|${m}`) ?? null; },
    async setCooldown(p, m, until) { cooldowns.set(`${p}|${m}`, until); },
    async ping() { return false; },
  };
  return store;
}

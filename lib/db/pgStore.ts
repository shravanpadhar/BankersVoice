import { and, count, desc, eq, gte, ilike, inArray, or, sql, sum } from "drizzle-orm";
import type { Db } from "./client";
import * as t from "./schema";
import type { CallOutcome, CallSession, ComplianceFlag, Customer, Loan, Turn } from "../types";
import { defaultState, type SessionListItem, type Store } from "./store";

const iso = (d: Date | string | null | undefined) => (d == null ? null : d instanceof Date ? d.toISOString() : d);

function toSession(r: typeof t.callSessions.$inferSelect): CallSession {
  return {
    id: r.id, twilioCallSid: r.twilioCallSid, mode: r.mode as CallSession["mode"], scenarioId: r.scenarioId,
    personaId: r.personaId as CallSession["personaId"], customerId: r.customerId, startedAt: iso(r.startedAt)!,
    endedAt: iso(r.endedAt), durationS: r.durationS, endReason: r.endReason,
    handoffChain: (r.handoffChain ?? []) as CallSession["handoffChain"], callerIpHash: r.callerIpHash,
    identityVerified: r.identityVerified, languageFinal: r.languageFinal, state: defaultState(r.state as object),
  };
}
const toCustomer = (r: typeof t.customers.$inferSelect): Customer => ({
  id: r.id, fullName: r.fullName, preferredLanguage: r.preferredLanguage as Customer["preferredLanguage"], phoneMasked: r.phoneMasked,
  dobYear: r.dobYear, mobileLast4: r.mobileLast4, segment: r.segment, riskScore: r.riskScore, riskBand: r.riskBand as Customer["riskBand"],
  collectionsPaused: r.collectionsPaused,
});
const toLoan = (r: typeof t.loans.$inferSelect): Loan => ({ ...r, product: r.product as Loan["product"], status: r.status as Loan["status"] });
const toTurn = (r: typeof t.turns.$inferSelect): Turn => ({
  ...r, role: r.role as Turn["role"], personaId: r.personaId as Turn["personaId"], createdAt: iso(r.createdAt)!,
});
const toOutcome = (r: typeof t.callOutcomes.$inferSelect): CallOutcome => ({
  ...r, disposition: r.disposition as CallOutcome["disposition"], sentiment: r.sentiment as CallOutcome["sentiment"],
});
const toFlag = (r: typeof t.complianceFlags.$inferSelect): ComplianceFlag => ({
  ...r, severity: r.severity as ComplianceFlag["severity"], source: r.source as ComplianceFlag["source"],
});

export function createPgStore(db: Db): Store {
  return {
    kind: "postgres",
    async listCustomers() {
      const rows = await db.select().from(t.customers).innerJoin(t.loans, eq(t.loans.customerId, t.customers.id)).orderBy(t.customers.fullName);
      return rows.map((r) => ({ customer: toCustomer(r.customers), loan: toLoan(r.loans) }));
    },
    async getCustomer(id) {
      const [r] = await db.select().from(t.customers).where(eq(t.customers.id, id)).limit(1);
      return r ? toCustomer(r) : null;
    },
    async getLoanForCustomer(id) {
      const [r] = await db.select().from(t.loans).where(eq(t.loans.customerId, id)).limit(1);
      return r ? toLoan(r) : null;
    },
    async setCollectionsPaused(id, paused) {
      await db.update(t.customers).set({ collectionsPaused: paused }).where(eq(t.customers.id, id));
    },
    async createSession(s) {
      const [r] = await db.insert(t.callSessions).values({
        mode: s.mode, scenarioId: s.scenarioId, personaId: s.personaId, customerId: s.customerId,
        callerIpHash: s.callerIpHash ?? null, twilioCallSid: s.twilioCallSid ?? null,
        handoffChain: s.handoffChain ?? [s.personaId], state: defaultState(s.state),
      }).returning();
      return toSession(r);
    },
    async getSession(id) {
      const [r] = await db.select().from(t.callSessions).where(eq(t.callSessions.id, id)).limit(1);
      return r ? toSession(r) : null;
    },
    async getSessionByCallSid(sid) {
      const [r] = await db.select().from(t.callSessions).where(eq(t.callSessions.twilioCallSid, sid)).limit(1);
      return r ? toSession(r) : null;
    },
    async updateSession(id, p) {
      const v: Partial<typeof t.callSessions.$inferInsert> = {};
      if (p.twilioCallSid !== undefined) v.twilioCallSid = p.twilioCallSid;
      if (p.scenarioId !== undefined) v.scenarioId = p.scenarioId;
      if (p.personaId !== undefined) v.personaId = p.personaId;
      if (p.endedAt !== undefined) v.endedAt = p.endedAt ? new Date(p.endedAt) : null;
      if (p.durationS !== undefined) v.durationS = p.durationS;
      if (p.endReason !== undefined) v.endReason = p.endReason;
      if (p.handoffChain !== undefined) v.handoffChain = p.handoffChain;
      if (p.identityVerified !== undefined) v.identityVerified = p.identityVerified;
      if (p.languageFinal !== undefined) v.languageFinal = p.languageFinal;
      if (p.state !== undefined) v.state = p.state;
      if (Object.keys(v).length) await db.update(t.callSessions).set(v).where(eq(t.callSessions.id, id));
    },
    async addTurn(turn) {
      let idx = turn.idx;
      if (idx === undefined) {
        const [m] = await db.select({ n: sql<number>`coalesce(max(${t.turns.idx}) + 1, 0)` }).from(t.turns).where(eq(t.turns.sessionId, turn.sessionId));
        idx = Number(m?.n ?? 0);
      }
      const [r] = await db.insert(t.turns).values({
        sessionId: turn.sessionId, idx, role: turn.role, personaId: turn.personaId, text: turn.text,
        toolName: turn.toolName ?? null, toolArgs: turn.toolArgs ?? null, toolResult: turn.toolResult ?? null,
        toolCallId: turn.toolCallId ?? null, interrupted: turn.interrupted ?? false, model: turn.model ?? null,
        fallbackUsed: turn.fallbackUsed ?? false, tPromptMs: turn.tPromptMs ?? null, tFirstTokenMs: turn.tFirstTokenMs ?? null,
        tTotalMs: turn.tTotalMs ?? null,
      }).returning();
      return toTurn(r);
    },
    async listTurns(id) {
      return (await db.select().from(t.turns).where(eq(t.turns.sessionId, id)).orderBy(t.turns.idx, t.turns.id)).map(toTurn);
    },
    async addFlag(f) { await db.insert(t.complianceFlags).values({ ...f, id: undefined }); },
    async listFlags(id) { return (await db.select().from(t.complianceFlags).where(eq(t.complianceFlags.sessionId, id))).map(toFlag); },
    async addTicket(x) {
      const [r] = await db.insert(t.tickets).values({ sessionId: x.sessionId, customerId: x.customerId, type: x.type, description: x.description, status: x.status }).returning();
      return { ...r, createdAt: iso(r.createdAt)! };
    },
    async addPaymentLink(x) {
      const [r] = await db.insert(t.paymentLinks).values({ sessionId: x.sessionId, loanId: x.loanId, amountInr: x.amountInr, url: x.url }).returning();
      return { ...r, createdAt: iso(r.createdAt)! };
    },
    async addPromise(x) {
      const [r] = await db.insert(t.promisesToPay).values({ sessionId: x.sessionId, loanId: x.loanId, promiseDate: x.promiseDate, amountInr: x.amountInr }).returning();
      return { ...r, createdAt: iso(r.createdAt)! };
    },
    async addCallback(x) {
      const [r] = await db.insert(t.callbacks).values({ sessionId: x.sessionId, customerId: x.customerId, scheduledFor: new Date(x.scheduledFor), reason: x.reason }).returning();
      return { ...r, scheduledFor: iso(r.scheduledFor)!, createdAt: iso(r.createdAt)! };
    },
    async sessionArtifacts(id) {
      const [tk, pl, pr, cb] = await Promise.all([
        db.select().from(t.tickets).where(eq(t.tickets.sessionId, id)),
        db.select().from(t.paymentLinks).where(eq(t.paymentLinks.sessionId, id)),
        db.select().from(t.promisesToPay).where(eq(t.promisesToPay.sessionId, id)),
        db.select().from(t.callbacks).where(eq(t.callbacks.sessionId, id)),
      ]);
      return {
        tickets: tk.map((r) => ({ ...r, createdAt: iso(r.createdAt)! })),
        paymentLinks: pl.map((r) => ({ ...r, createdAt: iso(r.createdAt)! })),
        promises: pr.map((r) => ({ ...r, createdAt: iso(r.createdAt)! })),
        callbacks: cb.map((r) => ({ ...r, scheduledFor: iso(r.scheduledFor)!, createdAt: iso(r.createdAt)! })),
      };
    },
    async hasOpenDispute(customerId) {
      const [r] = await db.select({ n: count() }).from(t.tickets)
        .where(and(eq(t.tickets.customerId, customerId), eq(t.tickets.type, "dispute"), eq(t.tickets.status, "open")));
      return Number(r?.n ?? 0) > 0;
    },
    async upsertOutcome(o) {
      await db.insert(t.callOutcomes).values(o).onConflictDoUpdate({ target: t.callOutcomes.sessionId, set: { ...o } });
    },
    async getOutcome(id) {
      const [r] = await db.select().from(t.callOutcomes).where(eq(t.callOutcomes.sessionId, id)).limit(1);
      return r ? toOutcome(r) : null;
    },
    async listSessions(q) {
      const conds = [];
      if (q.personaId) conds.push(sql`${q.personaId} = any(${t.callSessions.handoffChain})`);
      if (q.mode) conds.push(eq(t.callSessions.mode, q.mode));
      if (q.search) conds.push(or(ilike(t.callSessions.scenarioId, `%${q.search}%`), ilike(t.customers.fullName, `%${q.search}%`)));
      const where = conds.length ? and(...conds) : undefined;
      const rows = await db.select({ s: t.callSessions, o: t.callOutcomes, name: t.customers.fullName })
        .from(t.callSessions)
        .leftJoin(t.callOutcomes, eq(t.callOutcomes.sessionId, t.callSessions.id))
        .leftJoin(t.customers, eq(t.customers.id, t.callSessions.customerId))
        .where(where).orderBy(desc(t.callSessions.startedAt)).limit(q.limit).offset(q.offset);
      const [{ n }] = await db.select({ n: count() }).from(t.callSessions)
        .leftJoin(t.customers, eq(t.customers.id, t.callSessions.customerId)).where(where);
      const ids = rows.map((r) => r.s.id);
      const fl = ids.length
        ? await db.select({ sid: t.complianceFlags.sessionId, sev: t.complianceFlags.severity, n: count() }).from(t.complianceFlags)
            .where(inArray(t.complianceFlags.sessionId, ids)).groupBy(t.complianceFlags.sessionId, t.complianceFlags.severity)
        : [];
      const items: SessionListItem[] = rows.map((r) => ({
        ...toSession(r.s), outcome: r.o ? toOutcome(r.o) : null, customerName: r.name ?? null,
        hardFlags: Number(fl.find((f) => f.sid === r.s.id && f.sev === "hard")?.n ?? 0),
        softFlags: Number(fl.find((f) => f.sid === r.s.id && f.sev === "soft")?.n ?? 0),
      }));
      return { items, total: Number(n) };
    },
    async metricsRows(since) {
      const ss = (await db.select().from(t.callSessions).where(gte(t.callSessions.startedAt, since))).map(toSession);
      const ids = ss.map((s) => s.id);
      if (!ids.length) return { sessions: [], outcomes: [], assistantTurns: [], flags: [] };
      const [oc, tu, fl] = await Promise.all([
        db.select().from(t.callOutcomes).where(inArray(t.callOutcomes.sessionId, ids)),
        db.select({ sessionId: t.turns.sessionId, personaId: t.turns.personaId, tFirstTokenMs: t.turns.tFirstTokenMs, tTotalMs: t.turns.tTotalMs, fallbackUsed: t.turns.fallbackUsed, model: t.turns.model, createdAt: t.turns.createdAt })
          .from(t.turns).where(and(inArray(t.turns.sessionId, ids), eq(t.turns.role, "assistant"))),
        db.select().from(t.complianceFlags).where(inArray(t.complianceFlags.sessionId, ids)),
      ]);
      return {
        sessions: ss, outcomes: oc.map(toOutcome), flags: fl.map(toFlag),
        assistantTurns: tu.map((r) => ({ ...r, personaId: r.personaId as Turn["personaId"], createdAt: iso(r.createdAt)! })),
      };
    },
    async incrementUsage(ip, day, kind) {
      const col = kind === "calls" ? t.demoUsage.calls : t.demoUsage.textSessions;
      const [r] = await db.insert(t.demoUsage).values({ ipHash: ip, day, calls: kind === "calls" ? 1 : 0, textSessions: kind === "textSessions" ? 1 : 0 })
        .onConflictDoUpdate({ target: [t.demoUsage.ipHash, t.demoUsage.day], set: { [kind]: sql`${col} + 1` } })
        .returning();
      return kind === "calls" ? r.calls : r.textSessions;
    },
    async getUsage(ip, day) {
      const [r] = await db.select().from(t.demoUsage).where(and(eq(t.demoUsage.ipHash, ip), eq(t.demoUsage.day, day))).limit(1);
      return { calls: r?.calls ?? 0, textSessions: r?.textSessions ?? 0 };
    },
    async totalCallsOn(day) {
      const [r] = await db.select({ n: sum(t.demoUsage.calls) }).from(t.demoUsage).where(eq(t.demoUsage.day, day));
      return Number(r?.n ?? 0);
    },
    async getCooldown(p, m) {
      const [r] = await db.select().from(t.providerCooldowns).where(and(eq(t.providerCooldowns.provider, p), eq(t.providerCooldowns.model, m))).limit(1);
      return r ? r.until : null;
    },
    async setCooldown(p, m, until) {
      await db.insert(t.providerCooldowns).values({ provider: p, model: m, until })
        .onConflictDoUpdate({ target: [t.providerCooldowns.provider, t.providerCooldowns.model], set: { until } });
    },
    async ping() {
      await db.execute(sql`select 1`);
      return true;
    },
  };
}

import type { CallOutcome, CallSession, ComplianceFlag, Customer, Loan, Mode, PersonaId, SessionState, Turn } from "../types";

export interface Ticket { id?: number; sessionId: string | null; customerId: string | null; type: string; description: string; status: string; createdAt?: string }
export interface PaymentLink { id?: number; sessionId: string | null; loanId: string | null; amountInr: number; url: string; createdAt?: string }
export interface Promise2Pay { id?: number; sessionId: string | null; loanId: string | null; promiseDate: string; amountInr: number; createdAt?: string }
export interface Callback { id?: number; sessionId: string | null; customerId: string | null; scheduledFor: string; reason: string; createdAt?: string }

export interface SessionListItem extends CallSession {
  outcome: CallOutcome | null;
  hardFlags: number;
  softFlags: number;
  customerName: string | null;
}

export interface MetricsRows {
  sessions: CallSession[];
  outcomes: CallOutcome[];
  assistantTurns: Pick<Turn, "sessionId" | "personaId" | "tFirstTokenMs" | "tTotalMs" | "fallbackUsed" | "model" | "createdAt">[];
  flags: ComplianceFlag[];
}

export interface NewSession {
  mode: Mode;
  scenarioId: string;
  personaId: PersonaId;
  customerId: string | null;
  callerIpHash?: string | null;
  twilioCallSid?: string | null;
  state?: Partial<SessionState>;
  handoffChain?: PersonaId[];
}

export interface Store {
  kind: "postgres" | "memory";
  listCustomers(): Promise<{ customer: Customer; loan: Loan }[]>;
  getCustomer(id: string): Promise<Customer | null>;
  getLoanForCustomer(customerId: string): Promise<Loan | null>;
  setCollectionsPaused(customerId: string, paused: boolean): Promise<void>;

  createSession(s: NewSession): Promise<CallSession>;
  getSession(id: string): Promise<CallSession | null>;
  getSessionByCallSid(sid: string): Promise<CallSession | null>;
  updateSession(id: string, patch: Partial<Omit<CallSession, "id">>): Promise<void>;

  addTurn(t: Omit<Turn, "idx" | "id"> & { idx?: number }): Promise<Turn>;
  listTurns(sessionId: string): Promise<Turn[]>;

  addFlag(f: ComplianceFlag): Promise<void>;
  listFlags(sessionId: string): Promise<ComplianceFlag[]>;

  addTicket(t: Ticket): Promise<Ticket>;
  addPaymentLink(p: PaymentLink): Promise<PaymentLink>;
  addPromise(p: Promise2Pay): Promise<Promise2Pay>;
  addCallback(c: Callback): Promise<Callback>;
  sessionArtifacts(sessionId: string): Promise<{ tickets: Ticket[]; paymentLinks: PaymentLink[]; promises: Promise2Pay[]; callbacks: Callback[] }>;
  hasOpenDispute(customerId: string): Promise<boolean>;

  upsertOutcome(o: CallOutcome): Promise<void>;
  getOutcome(sessionId: string): Promise<CallOutcome | null>;

  listSessions(q: { limit: number; offset: number; personaId?: string; mode?: string; search?: string }): Promise<{ items: SessionListItem[]; total: number }>;
  metricsRows(since: Date): Promise<MetricsRows>;

  incrementUsage(ipHash: string, day: string, kind: "calls" | "textSessions"): Promise<number>;
  getUsage(ipHash: string, day: string): Promise<{ calls: number; textSessions: number }>;
  totalCallsOn(day: string): Promise<number>;

  getCooldown(provider: string, model: string): Promise<Date | null>;
  setCooldown(provider: string, model: string, until: Date): Promise<void>;

  ping(): Promise<boolean>;
}

export const defaultState = (s?: Partial<SessionState>): SessionState => ({ verifyAttempts: 0, language: "en-IN", ...s });

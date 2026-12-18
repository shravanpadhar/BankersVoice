export type PersonaId = "priya" | "arjun" | "meera" | "rao" | "greeter";
export type Mode = "voice" | "text";
export type Language = "en-IN" | "hi-IN" | "multi";

export interface Customer {
  id: string;
  fullName: string;
  preferredLanguage: Language;
  phoneMasked: string;
  dobYear: number;
  mobileLast4: string;
  segment: string;
  riskScore: number;
  riskBand: "low" | "med" | "high";
  collectionsPaused: boolean;
}

export interface Loan {
  id: string;
  customerId: string;
  product: "home" | "car" | "personal" | "card";
  accountLast4: string;
  principalInr: number;
  outstandingInr: number;
  emiInr: number;
  emiDueDay: number;
  daysPastDue: number;
  lastBounceDate: string | null;
  bounceChargeInr: number;
  status: "active" | "overdue" | "closed" | "foreclosure_requested";
  fdMaturityDate: string | null;
  kycDueDate: string | null;
}

export interface SessionState {
  verifyAttempts: number;
  ended?: boolean;
  endPending?: { disposition: string; summary: string };
  handoffPending?: { next: PersonaId; reason: string; summary: string };
  language: Language;
  toolRounds?: number;
  ptp?: { date: string; amountInr: number };
  survey?: { csat?: number; nps?: number; comment?: string };
  ticketRaised?: boolean;
  paymentLinkSent?: boolean;
  callbackScheduled?: boolean;
  wrapUpSent?: boolean;
  hardFlags?: number;
  handoffContext?: string;
}

export interface CallSession {
  id: string;
  twilioCallSid: string | null;
  mode: Mode;
  scenarioId: string;
  personaId: PersonaId;
  customerId: string | null;
  startedAt: string;
  endedAt: string | null;
  durationS: number | null;
  endReason: string | null;
  handoffChain: PersonaId[];
  callerIpHash: string | null;
  identityVerified: boolean;
  languageFinal: string | null;
  state: SessionState;
}

export interface Turn {
  id?: number;
  sessionId: string;
  idx: number;
  role: "user" | "assistant" | "tool" | "system";
  personaId: PersonaId | null;
  text: string;
  toolName?: string | null;
  toolArgs?: unknown;
  toolResult?: unknown;
  toolCallId?: string | null;
  interrupted?: boolean;
  model?: string | null;
  fallbackUsed?: boolean;
  tPromptMs?: number | null;
  tFirstTokenMs?: number | null;
  tTotalMs?: number | null;
  createdAt?: string;
}

export type Disposition =
  | "ptp" | "paid" | "callback" | "dispute" | "refused" | "survey_done"
  | "closure_confirmed" | "no_contact" | "system_unavailable" | "other";

export const DISPOSITIONS: Disposition[] = [
  "ptp", "paid", "callback", "dispute", "refused", "survey_done",
  "closure_confirmed", "no_contact", "system_unavailable", "other",
];

export interface CallOutcome {
  sessionId: string;
  disposition: Disposition;
  ptpDate: string | null;
  ptpAmountInr: number | null;
  csat: number | null;
  nps: number | null;
  sentiment: "pos" | "neu" | "neg";
  summary: string;
  nextAction: string;
  personaConsistency: number | null;
}

export interface ComplianceFlag {
  id?: number;
  sessionId: string;
  turnIdx: number;
  rule: string;
  severity: "hard" | "soft";
  source: "agent" | "customer" | "analysis";
  detail: string;
}

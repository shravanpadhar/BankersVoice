import {
  pgTable, uuid, text, integer, real, timestamp, date, boolean, bigserial, jsonb, index, uniqueIndex, primaryKey,
} from "drizzle-orm/pg-core";

export const customers = pgTable("customers", {
  id: uuid("id").primaryKey().defaultRandom(),
  fullName: text("full_name").notNull(),
  preferredLanguage: text("preferred_language").notNull().default("en-IN"), // en-IN | hi-IN | multi
  phoneMasked: text("phone_masked").notNull(),
  dobYear: integer("dob_year").notNull(),
  mobileLast4: text("mobile_last4").notNull(),
  segment: text("segment").notNull(),
  riskScore: real("risk_score").notNull().default(0.5),
  riskBand: text("risk_band").notNull().default("med"), // low | med | high
  collectionsPaused: boolean("collections_paused").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const loans = pgTable("loans", {
  id: uuid("id").primaryKey().defaultRandom(),
  customerId: uuid("customer_id").notNull().references(() => customers.id, { onDelete: "cascade" }),
  product: text("product").notNull(), // home | car | personal | card
  accountLast4: text("account_last4").notNull(),
  principalInr: integer("principal_inr").notNull(),
  outstandingInr: integer("outstanding_inr").notNull(),
  emiInr: integer("emi_inr").notNull(),
  emiDueDay: integer("emi_due_day").notNull(),
  daysPastDue: integer("days_past_due").notNull().default(0),
  lastBounceDate: date("last_bounce_date"),
  bounceChargeInr: integer("bounce_charge_inr").notNull().default(0),
  status: text("status").notNull().default("active"), // active | overdue | closed | foreclosure_requested
  fdMaturityDate: date("fd_maturity_date"),
  kycDueDate: date("kyc_due_date"),
});

export const callSessions = pgTable(
  "call_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    twilioCallSid: text("twilio_call_sid").unique(),
    mode: text("mode").notNull(), // voice | text
    scenarioId: text("scenario_id").notNull(),
    personaId: text("persona_id").notNull(),
    customerId: uuid("customer_id").references(() => customers.id),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    durationS: integer("duration_s"),
    endReason: text("end_reason"),
    handoffChain: text("handoff_chain").array().notNull().default([]),
    callerIpHash: text("caller_ip_hash"),
    identityVerified: boolean("identity_verified").notNull().default(false),
    languageFinal: text("language_final"),
    /** Engine state (verify attempts, flags) so stateless functions can resume a session. */
    state: jsonb("state").notNull().default({}),
  },
  (t) => [index("call_sessions_started_idx").on(t.startedAt), index("call_sessions_persona_idx").on(t.personaId)],
);

export const turns = pgTable(
  "turns",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    sessionId: uuid("session_id").notNull().references(() => callSessions.id, { onDelete: "cascade" }),
    idx: integer("idx").notNull(),
    role: text("role").notNull(), // user | assistant | tool | system
    personaId: text("persona_id"),
    text: text("text").notNull().default(""),
    toolName: text("tool_name"),
    toolArgs: jsonb("tool_args"),
    toolResult: jsonb("tool_result"),
    toolCallId: text("tool_call_id"),
    interrupted: boolean("interrupted").notNull().default(false),
    model: text("model"),
    fallbackUsed: boolean("fallback_used").notNull().default(false),
    tPromptMs: integer("t_prompt_ms"),
    tFirstTokenMs: integer("t_first_token_ms"),
    tTotalMs: integer("t_total_ms"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("turns_session_idx").on(t.sessionId, t.idx)],
);

export const callOutcomes = pgTable("call_outcomes", {
  sessionId: uuid("session_id").primaryKey().references(() => callSessions.id, { onDelete: "cascade" }),
  disposition: text("disposition").notNull(),
  ptpDate: date("ptp_date"),
  ptpAmountInr: integer("ptp_amount_inr"),
  csat: integer("csat"),
  nps: integer("nps"),
  sentiment: text("sentiment").notNull().default("neu"),
  summary: text("summary").notNull().default(""),
  nextAction: text("next_action").notNull().default(""),
  personaConsistency: real("persona_consistency"),
});

export const complianceFlags = pgTable("compliance_flags", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  sessionId: uuid("session_id").notNull().references(() => callSessions.id, { onDelete: "cascade" }),
  turnIdx: integer("turn_idx").notNull(),
  rule: text("rule").notNull(),
  severity: text("severity").notNull(), // hard | soft
  source: text("source").notNull().default("agent"), // agent | customer | analysis
  detail: text("detail").notNull().default(""),
});

export const tickets = pgTable("tickets", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  sessionId: uuid("session_id").references(() => callSessions.id, { onDelete: "set null" }),
  customerId: uuid("customer_id").references(() => customers.id),
  type: text("type").notNull(),
  description: text("description").notNull(),
  status: text("status").notNull().default("open"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const paymentLinks = pgTable("payment_links", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  sessionId: uuid("session_id").references(() => callSessions.id, { onDelete: "set null" }),
  loanId: uuid("loan_id").references(() => loans.id),
  amountInr: integer("amount_inr").notNull(),
  url: text("url").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const promisesToPay = pgTable("promises_to_pay", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  sessionId: uuid("session_id").references(() => callSessions.id, { onDelete: "set null" }),
  loanId: uuid("loan_id").references(() => loans.id),
  promiseDate: date("promise_date").notNull(),
  amountInr: integer("amount_inr").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const callbacks = pgTable("callbacks", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  sessionId: uuid("session_id").references(() => callSessions.id, { onDelete: "set null" }),
  customerId: uuid("customer_id").references(() => customers.id),
  scheduledFor: timestamp("scheduled_for", { withTimezone: true }).notNull(),
  reason: text("reason").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const demoUsage = pgTable(
  "demo_usage",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    ipHash: text("ip_hash").notNull(),
    day: date("day").notNull(),
    calls: integer("calls").notNull().default(0),
    textSessions: integer("text_sessions").notNull().default(0),
  },
  (t) => [uniqueIndex("demo_usage_ip_day_idx").on(t.ipHash, t.day)],
);

export const providerCooldowns = pgTable(
  "provider_cooldowns",
  {
    provider: text("provider").notNull(),
    model: text("model").notNull(),
    until: timestamp("until", { withTimezone: true }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.provider, t.model] })],
);

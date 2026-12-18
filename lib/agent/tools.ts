import { randomBytes } from "node:crypto";
import { z } from "zod";
import type { Store } from "../db/store";
import type { ToolDef } from "../llm/types";
import type { Scenario } from "../personas/scenarios";
import type { CallSession, Customer, Disposition, Loan, PersonaId } from "../types";
import { DISPOSITIONS } from "../types";
import { callbackSlotAllowed, istParts, parseIstDateTime } from "./guardrails";

export interface ToolContext {
  store: Store;
  session: CallSession; // mutated in place; engine persists it
  customer: Customer | null;
  loan: Loan | null;
  scenario: Scenario;
  now?: Date;
  baseUrl?: string;
}

export interface ToolOutcome {
  /** JSON-serialisable result fed back to the LLM. */
  result: Record<string, unknown>;
  /** Short line for the UI tool chip, e.g. "Promise to pay recorded: ₹12,450 on 2027-01-10". */
  chip?: string;
  ok: boolean;
}

const fmtInr = (n: number) => "₹" + n.toLocaleString("en-IN");

export const TOOL_DEFS: ToolDef[] = [
  { type: "function", function: { name: "verify_identity", description: "Verify the customer's identity with year of birth and last 4 digits of their registered mobile. Max 2 attempts.",
    parameters: { type: "object", properties: { dob_year: { type: "integer", description: "Four-digit birth year" }, mobile_last4: { type: "string", description: "Last 4 digits of registered mobile" } }, required: ["dob_year", "mobile_last4"] } } },
  { type: "function", function: { name: "get_account_summary", description: "Get the verified customer's loan/card facts: amounts due, due dates, days past due, charges. Requires verified identity.",
    parameters: { type: "object", properties: { loan_ref: { type: "string", description: "Optional last 4 digits of the account" } } } } },
  { type: "function", function: { name: "record_promise_to_pay", description: "Record the customer's promise to pay on a date (YYYY-MM-DD, within 30 days) for an amount in rupees.",
    parameters: { type: "object", properties: { date: { type: "string" }, amount_inr: { type: "integer" } }, required: ["date", "amount_inr"] } } },
  { type: "function", function: { name: "schedule_callback", description: "Schedule a callback between 08:00 and 19:00 IST. datetime_ist format YYYY-MM-DDTHH:mm.",
    parameters: { type: "object", properties: { datetime_ist: { type: "string" }, reason: { type: "string" } }, required: ["datetime_ist", "reason"] } } },
  { type: "function", function: { name: "send_payment_link", description: "Send a secure payment link to the customer's registered mobile for an amount in rupees.",
    parameters: { type: "object", properties: { amount_inr: { type: "integer" } }, required: ["amount_inr"] } } },
  { type: "function", function: { name: "record_survey", description: "Record survey scores: csat 1-5, nps 0-10, optional comment.",
    parameters: { type: "object", properties: { csat: { type: "integer" }, nps: { type: "integer" }, comment: { type: "string" } }, required: ["csat", "nps"] } } },
  { type: "function", function: { name: "raise_ticket", description: "Raise a service ticket. type: dispute | stop_calls | complaint | card_block | restructuring | other. A dispute or stop_calls ticket pauses collection calls.",
    parameters: { type: "object", properties: { type: { type: "string" }, description: { type: "string" } }, required: ["type", "description"] } } },
  { type: "function", function: { name: "handoff_to_persona", description: "Transfer the call to another department persona: priya (reminders/service), arjun (collections/risk/fraud), meera (feedback/app), rao (closure/escalation/restructuring).",
    parameters: { type: "object", properties: { persona_id: { type: "string", enum: ["priya", "arjun", "meera", "rao"] }, reason: { type: "string" } }, required: ["persona_id", "reason"] } } },
  { type: "function", function: { name: "end_call", description: "End the call after your goodbye line. disposition: " + DISPOSITIONS.join(" | "),
    parameters: { type: "object", properties: { disposition: { type: "string", enum: DISPOSITIONS }, summary: { type: "string" } }, required: ["disposition", "summary"] } } },
];

const schemas = {
  verify_identity: z.object({ dob_year: z.coerce.number().int(), mobile_last4: z.coerce.string() }),
  get_account_summary: z.object({ loan_ref: z.coerce.string().optional() }),
  record_promise_to_pay: z.object({ date: z.string(), amount_inr: z.coerce.number() }),
  schedule_callback: z.object({ datetime_ist: z.string(), reason: z.string().default("callback") }),
  send_payment_link: z.object({ amount_inr: z.coerce.number() }),
  record_survey: z.object({ csat: z.coerce.number().int(), nps: z.coerce.number().int(), comment: z.string().optional() }),
  raise_ticket: z.object({ type: z.string(), description: z.string().default("") }),
  handoff_to_persona: z.object({ persona_id: z.enum(["priya", "arjun", "meera", "rao"]), reason: z.string().default("") }),
  end_call: z.object({ disposition: z.string(), summary: z.string().default("") }),
};
export type ToolName = keyof typeof schemas;

function addDaysIso(base: string, days: number): string {
  return new Date(new Date(base + "T00:00:00Z").getTime() + days * 86400000).toISOString().slice(0, 10);
}

function nextDueDate(today: string, day: number): string {
  const [y, m, d] = today.split("-").map(Number);
  const thisMonth = new Date(Date.UTC(y, m - 1, Math.min(day, 28)));
  if (d <= day) return thisMonth.toISOString().slice(0, 10);
  return new Date(Date.UTC(y, m, Math.min(day, 28))).toISOString().slice(0, 10);
}

export function accountSummary(loan: Loan, today: string) {
  const overdueEmis = loan.daysPastDue > 0 ? Math.max(1, Math.ceil(loan.daysPastDue / 30)) : 0;
  const totalDue = overdueEmis * loan.emiInr + loan.bounceChargeInr;
  return {
    product: loan.product,
    account_ending: loan.accountLast4,
    status: loan.status,
    emi_inr: loan.emiInr,
    next_due_date: nextDueDate(today, loan.emiDueDay),
    days_past_due: loan.daysPastDue,
    overdue_amount_inr: overdueEmis * loan.emiInr,
    bounce_charge_inr: loan.bounceChargeInr,
    total_due_now_inr: totalDue,
    outstanding_principal_inr: loan.outstandingInr,
    last_bounce_date: loan.lastBounceDate,
    fd_maturity_date: loan.fdMaturityDate,
    kyc_due_date: loan.kycDueDate,
    noc_dispatch: loan.status === "closed" ? "NOC dispatched within 15 working days to the registered address" : undefined,
    lien_removal: loan.status === "closed" && (loan.product === "car" || loan.product === "home")
      ? (loan.product === "car" ? "Hypothecation removal: take Form 35 and the NOC to the RTO" : "Original property documents returned at the branch; lien marked removed")
      : undefined,
  };
}

export async function runTool(name: string, rawArgs: unknown, ctx: ToolContext): Promise<ToolOutcome> {
  const { session, store, customer, loan } = ctx;
  const st = session.state;
  const today = istParts(ctx.now).dateIso;
  const schema = schemas[name as ToolName];
  if (!schema) return { ok: false, result: { error: `Unknown tool ${name}` } };
  const parsed = schema.safeParse(rawArgs ?? {});
  if (!parsed.success) return { ok: false, result: { error: "Invalid arguments", issues: parsed.error.issues.map((i) => i.path.join(".") + ": " + i.message) } };
  const needVerified = (): ToolOutcome | null =>
    session.identityVerified ? null : { ok: false, result: { error: "identity_not_verified", instruction: "Verify identity with verify_identity first. Do not mention amounts." } };

  switch (name as ToolName) {
    case "verify_identity": {
      if (!customer) return { ok: false, result: { error: "No customer on this call" } };
      if (session.identityVerified) return { ok: true, result: { verified: true, note: "Already verified" } };
      if (st.verifyAttempts >= 2) return { ok: false, result: { verified: false, attempts_left: 0, instruction: "End the call politely with disposition no_contact." } };
      st.verifyAttempts += 1;
      const { dob_year, mobile_last4 } = parsed.data as z.infer<typeof schemas.verify_identity>;
      const ok = dob_year === customer.dobYear && String(mobile_last4).replace(/\D/g, "").slice(-4) === customer.mobileLast4;
      if (ok) {
        session.identityVerified = true;
        return { ok: true, chip: "Identity verified", result: { verified: true } };
      }
      const left = 2 - st.verifyAttempts;
      return {
        ok: false, chip: left ? "Identity check failed (1 try left)" : "Identity check failed",
        result: left
          ? { verified: false, attempts_left: left, instruction: "Politely ask them to try once more." }
          : { verified: false, attempts_left: 0, instruction: "Apologise, say you can't discuss the account, and call end_call with disposition no_contact." },
      };
    }
    case "get_account_summary": {
      const block = needVerified();
      if (block) return block;
      if (!loan) return { ok: false, result: { error: "No account found" } };
      return { ok: true, chip: "Account summary fetched", result: accountSummary(loan, today) };
    }
    case "record_promise_to_pay": {
      const block = needVerified();
      if (block) return block;
      if (!loan) return { ok: false, result: { error: "No account found" } };
      if (ctx.customer?.collectionsPaused) return { ok: false, result: { error: "Collections paused due to open dispute" } };
      const { date, amount_inr } = parsed.data as z.infer<typeof schemas.record_promise_to_pay>;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { ok: false, result: { error: "date must be YYYY-MM-DD" } };
      if (date < today) return { ok: false, result: { error: "Promise date is in the past" } };
      if (date > addDaysIso(today, 30)) return { ok: false, result: { error: "Promise date must be within 30 days", latest_allowed: addDaysIso(today, 30) } };
      const amount = Math.round(amount_inr);
      const cap = Math.max(loan.outstandingInr, accountSummary(loan, today).total_due_now_inr);
      if (amount <= 0 || amount > cap) return { ok: false, result: { error: "Amount must be positive and not more than the outstanding amount", max_inr: cap } };
      await store.addPromise({ sessionId: session.id, loanId: loan.id, promiseDate: date, amountInr: amount });
      st.ptp = { date, amountInr: amount };
      return { ok: true, chip: `Promise to pay recorded: ${fmtInr(amount)} on ${date}`, result: { recorded: true, date, amount_inr: amount } };
    }
    case "schedule_callback": {
      const { datetime_ist, reason } = parsed.data as z.infer<typeof schemas.schedule_callback>;
      const d = parseIstDateTime(datetime_ist);
      if (!d) return { ok: false, result: { error: "datetime_ist must be YYYY-MM-DDTHH:mm" } };
      const allowed = callbackSlotAllowed(d, ctx.now);
      if (!allowed.ok) return { ok: false, result: { error: allowed.reason } };
      await store.addCallback({ sessionId: session.id, customerId: customer?.id ?? null, scheduledFor: d.toISOString(), reason });
      st.callbackScheduled = true;
      return { ok: true, chip: `Callback scheduled: ${datetime_ist.replace("T", " ")} IST`, result: { scheduled: true, datetime_ist } };
    }
    case "send_payment_link": {
      const block = needVerified();
      if (block) return block;
      if (!loan) return { ok: false, result: { error: "No account found" } };
      const amount = Math.round((parsed.data as z.infer<typeof schemas.send_payment_link>).amount_inr);
      if (amount <= 0 || amount > Math.max(loan.outstandingInr, accountSummary(loan, today).total_due_now_inr)) return { ok: false, result: { error: "Invalid amount" } };
      const token = randomBytes(6).toString("hex");
      const url = `${ctx.baseUrl ?? ""}/pay/mock/${token}`;
      await store.addPaymentLink({ sessionId: session.id, loanId: loan.id, amountInr: amount, url });
      st.paymentLinkSent = true;
      return { ok: true, chip: `Payment link sent: ${fmtInr(amount)} (mock)`, result: { sent: true, message: "Sent to the registered mobile number", amount_inr: amount } };
    }
    case "record_survey": {
      const { csat, nps, comment } = parsed.data as z.infer<typeof schemas.record_survey>;
      if (csat < 1 || csat > 5 || nps < 0 || nps > 10) return { ok: false, result: { error: "csat must be 1-5 and nps 0-10" } };
      st.survey = { csat, nps, comment };
      return { ok: true, chip: `Survey recorded: CSAT ${csat}/5, NPS ${nps}/10`, result: { recorded: true } };
    }
    case "raise_ticket": {
      const { type, description } = parsed.data as z.infer<typeof schemas.raise_ticket>;
      const ty = type.toLowerCase().replace(/\s+/g, "_");
      await store.addTicket({ sessionId: session.id, customerId: customer?.id ?? null, type: ty, description: description.slice(0, 500), status: "open" });
      st.ticketRaised = true;
      let paused = false;
      if ((ty === "dispute" || ty === "stop_calls") && customer) {
        await store.setCollectionsPaused(customer.id, true);
        customer.collectionsPaused = true;
        paused = true;
      }
      return { ok: true, chip: `Ticket raised: ${ty}${paused ? " (collection calls paused)" : ""}`, result: { raised: true, type: ty, collections_paused: paused } };
    }
    case "handoff_to_persona": {
      const { persona_id, reason } = parsed.data as z.infer<typeof schemas.handoff_to_persona>;
      if (!ctx.scenario.allowedHandoffs.includes(persona_id as PersonaId)) {
        return { ok: false, result: { error: `Handoff to ${persona_id} not allowed from this scenario`, allowed: ctx.scenario.allowedHandoffs } };
      }
      st.handoffPending = { next: persona_id as PersonaId, reason, summary: reason };
      return { ok: true, chip: `Handing off to ${persona_id}`, result: { handoff: true, instruction: "Do not say anything more; the transfer happens now." } };
    }
    case "end_call": {
      const { disposition, summary } = parsed.data as z.infer<typeof schemas.end_call>;
      const disp = (DISPOSITIONS as string[]).includes(disposition) ? (disposition as Disposition) : "other";
      st.endPending = { disposition: disp, summary };
      return { ok: true, chip: `Call ending (${disp})`, result: { ending: true } };
    }
  }
}

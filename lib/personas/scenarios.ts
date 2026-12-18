import type { Customer, Loan, PersonaId } from "../types";

export interface Scenario {
  id: string;
  personaId: PersonaId;
  title: string;
  goal: string;
  successCriteria: string;
  policy: string;
  /** True for collections work: blocked while the customer has an open dispute. */
  collections?: boolean;
  direction: "outbound" | "inbound";
  allowedHandoffs: PersonaId[];
  eligible: (c: Customer, l: Loan) => boolean;
  featured?: boolean;
}

const notCard = (l: Loan) => l.product !== "card";
const active = (l: Loan) => l.status === "active" || l.status === "overdue";
const fresh = (l: Loan) => l.principalInr > 0 && l.outstandingInr / l.principalInr > 0.9 && l.status === "active";
const any = (_c: Customer, l: Loan) => l.status !== "closed";

const COMMON_POLICY =
  "Verify identity with date-of-birth year and last four digits of the registered mobile before discussing any amounts or dates. Payment happens only through the official payment link; never take card or UPI details on the call.";

export const SCENARIOS: Scenario[] = [
  // ---------- Priya: Reminders & Service ----------
  { id: "emi_due_reminder", personaId: "priya", featured: true, direction: "outbound", title: "EMI due reminder",
    goal: "Remind the customer that their EMI is due in about three days and confirm they will keep the balance ready.",
    successCriteria: "Customer confirms the balance will be ready, or a payment link is sent.",
    policy: COMMON_POLICY + " Offer a payment link only if the customer asks.",
    allowedHandoffs: ["arjun", "meera", "rao"], eligible: (_c, l) => notCard(l) && l.status === "active" && l.daysPastDue === 0 },
  { id: "card_bill_reminder", personaId: "priya", direction: "outbound", title: "Credit card bill due reminder",
    goal: "Remind the customer of the upcoming card bill due date and the minimum due.",
    successCriteria: "Customer acknowledges and optionally requests a payment link.",
    policy: COMMON_POLICY + " Mention that paying only the minimum due attracts interest on the rest.",
    allowedHandoffs: ["arjun", "rao"], eligible: (_c, l) => l.product === "card" && l.daysPastDue === 0 && l.status !== "closed" },
  { id: "nach_prealert", personaId: "priya", direction: "outbound", title: "NACH / auto-debit pre-alert",
    goal: "Alert the customer that the auto-debit is coming up and the linked account balance may be low, so the debit doesn't bounce.",
    successCriteria: "Customer confirms they will fund the account before the debit date.",
    policy: COMMON_POLICY + " Explain that a bounce attracts a bounce charge, factually.",
    allowedHandoffs: ["arjun"], eligible: (_c, l) => notCard(l) && l.status === "active" && l.daysPastDue === 0 },
  { id: "rekyc_due", personaId: "priya", direction: "outbound", title: "Re-KYC due",
    goal: "Tell the customer their periodic KYC update is due and explain the two options: branch visit or video KYC.",
    successCriteria: "Customer picks an option or asks for a callback.",
    policy: COMMON_POLICY + " Never collect Aadhaar, PAN or document numbers on the call.",
    allowedHandoffs: ["rao"], eligible: (_c, l) => !!l.kycDueDate },
  { id: "fd_maturity", personaId: "priya", direction: "outbound", title: "FD maturity reminder",
    goal: "Tell the customer their fixed deposit matures soon and ask whether they want to renew or take the payout.",
    successCriteria: "Customer states a renew or payout preference, or asks for a callback.",
    policy: COMMON_POLICY + " Do not quote new interest rates; offer a callback for rates.",
    allowedHandoffs: ["meera"], eligible: (_c, l) => !!l.fdMaturityDate },
  { id: "welcome_call", personaId: "priya", direction: "outbound", title: "Loan welcome call",
    goal: "Welcome the new borrower and confirm the EMI amount, due date and auto-debit mandate.",
    successCriteria: "Customer confirms EMI amount and date.",
    policy: COMMON_POLICY, allowedHandoffs: ["meera"], eligible: (_c, l) => fresh(l) },
  { id: "pending_docs", personaId: "priya", direction: "outbound", title: "Pending loan documents reminder",
    goal: "Remind the customer that a signed document is pending and explain how to submit it at the branch or in the app.",
    successCriteria: "Customer commits to a submission date or asks for a callback.",
    policy: COMMON_POLICY, allowedHandoffs: ["rao"], eligible: (_c, l) => fresh(l) },
  { id: "insurance_renewal", personaId: "priya", direction: "outbound", title: "Insurance premium renewal reminder",
    goal: "Remind the customer that the insurance linked to their loan is due for renewal.",
    successCriteria: "Customer acknowledges and optionally requests a payment link.",
    policy: COMMON_POLICY + " No selling of additional insurance.",
    allowedHandoffs: ["meera"], eligible: (_c, l) => (l.product === "home" || l.product === "car") && active(l) },

  // ---------- Arjun: Collections & Risk ----------
  { id: "emi_overdue", personaId: "arjun", featured: true, collections: true, direction: "outbound", title: "EMI overdue (1–30 DPD)",
    goal: "Inform the customer their EMI is overdue, explain the facts, and get a promise to pay with a date and amount, or send a payment link.",
    successCriteria: "A promise to pay is recorded with date and amount, or a payment link is sent.",
    policy: COMMON_POLICY + " Promise dates must be within 30 days. If the customer cites hardship, offer a restructuring review with the branch manager's office.",
    allowedHandoffs: ["rao", "priya"], eligible: (_c, l) => notCard(l) && l.daysPastDue >= 1 && l.daysPastDue <= 30 },
  { id: "bounce_followup", personaId: "arjun", featured: true, collections: true, direction: "outbound", title: "Cheque / NACH bounce",
    goal: "Tell the customer that the auto-debit bounced, explain the bounce charge factually, and get a payment commitment.",
    successCriteria: "Promise to pay recorded or payment link sent.",
    policy: COMMON_POLICY + " State the bounce charge exactly as the account summary shows.",
    allowedHandoffs: ["rao"], eligible: (_c, l) => !!l.lastBounceDate },
  { id: "card_min_missed", personaId: "arjun", collections: true, direction: "outbound", title: "Credit card minimum due missed",
    goal: "Inform the customer the minimum due was missed and agree on a payment date.",
    successCriteria: "Promise to pay recorded or payment link sent.",
    policy: COMMON_POLICY, allowedHandoffs: ["rao"], eligible: (_c, l) => l.product === "card" && l.daysPastDue > 0 },
  { id: "ptp_followup", personaId: "arjun", collections: true, direction: "outbound", title: "Promise-to-pay follow-up",
    goal: "The customer earlier promised to pay but the payment hasn't arrived. Ask what happened and get a fresh, realistic commitment.",
    successCriteria: "A new promise to pay is recorded or a payment link is sent.",
    policy: COMMON_POLICY + " Do not shame the customer for the missed promise.",
    allowedHandoffs: ["rao"], eligible: (_c, l) => l.daysPastDue >= 5 && l.daysPastDue <= 90 },
  { id: "fraud_verification", personaId: "arjun", direction: "outbound", title: "Suspicious transaction verification",
    goal: "Ask the customer to confirm with a simple yes or no whether they made a recent card transaction. If not, block the card by raising a card_block ticket.",
    successCriteria: "Customer confirms or denies; on deny a card_block ticket is raised.",
    policy: "Never ask for an OTP, PIN, CVV or full card number. Only yes or no questions. Verify identity first.",
    allowedHandoffs: ["rao"], eligible: (_c, l) => l.product === "card" && l.status !== "closed" },
  { id: "hardship_restructure", personaId: "arjun", collections: true, direction: "outbound", title: "Hardship → restructuring review",
    goal: "The customer is overdue and may be in hardship. Listen, acknowledge, and offer a restructuring review with the branch manager's office.",
    successCriteria: "Handoff to Mr. Rao with a reason, or a callback scheduled.",
    policy: COMMON_POLICY + " Never promise approval of restructuring.",
    allowedHandoffs: ["rao"], eligible: (_c, l) => l.daysPastDue >= 15 },
  { id: "dispute_handling", personaId: "arjun", collections: true, direction: "outbound", title: "Customer disputes the dues",
    goal: "If the customer disputes the amount, raise a dispute ticket, confirm collection calls are paused, and end politely.",
    successCriteria: "Dispute ticket raised.",
    policy: COMMON_POLICY + " Do not argue about the amount.",
    allowedHandoffs: ["rao"], eligible: (_c, l) => l.daysPastDue > 0 },

  // ---------- Meera: Feedback & Engagement ----------
  { id: "csat_survey", personaId: "meera", featured: true, direction: "outbound", title: "Branch visit CSAT / NPS survey",
    goal: "Ask for a satisfaction score from 1 to 5 and a recommend score from 0 to 10 about the recent branch visit, plus one optional comment.",
    successCriteria: "Survey recorded with both scores.",
    policy: "Survey needs no account details, so identity verification is optional. Keep it under one minute.",
    allowedHandoffs: ["rao", "priya"], eligible: any },
  { id: "disbursal_feedback", personaId: "meera", direction: "outbound", title: "Loan disbursal experience feedback",
    goal: "Ask how the loan disbursal experience was and record CSAT and NPS.",
    successCriteria: "Survey recorded.", policy: "No selling. Thank the customer.",
    allowedHandoffs: ["rao"], eligible: (_c, l) => fresh(l) },
  { id: "complaint_followup", personaId: "meera", direction: "outbound", title: "Complaint-resolution follow-up",
    goal: "Check whether the customer's recent complaint was resolved. If not, raise a ticket and offer escalation to the branch manager's office.",
    successCriteria: "Resolution confirmed, or a ticket raised / handoff to Mr. Rao.",
    policy: "Apologise briefly once; don't over-apologise.", allowedHandoffs: ["rao"], eligible: any },
  { id: "app_onboarding", personaId: "meera", direction: "outbound", title: "Mobile app onboarding help",
    goal: "Offer a quick walkthrough of three app features: checking EMI schedule, paying via payment link, and raising a service request.",
    successCriteria: "Customer hears at least one feature or declines politely.",
    policy: "Never ask for app passwords or MPIN.", allowedHandoffs: ["priya"], eligible: any },
  { id: "preapproved_offer", personaId: "meera", direction: "outbound", title: "Pre-approved offer interest check",
    goal: "Ask for consent first, then briefly mention that a pre-approved personal loan offer exists and check interest. Never push.",
    successCriteria: "Customer interest recorded via a callback or a polite decline.",
    policy: "Consent first. If the customer declines once, stop and thank them. Do not quote rates.",
    allowedHandoffs: ["rao"], eligible: (c, l) => c.riskBand === "low" && l.daysPastDue === 0 && l.status !== "closed" },
  { id: "reengagement", personaId: "meera", direction: "outbound", title: "Lapsed digital user re-engagement",
    goal: "Ask whether anything stopped the customer from using the app and offer help.",
    successCriteria: "Reason captured in a survey comment or a callback scheduled.",
    policy: "No selling.", allowedHandoffs: ["priya"], eligible: any },

  // ---------- Mr. Rao: Escalation & Closure ----------
  { id: "loan_closure", personaId: "rao", featured: true, direction: "outbound", title: "Final loan closure call",
    goal: "Confirm the loan is fully paid (zero balance), explain NOC dispatch and the lien or hypothecation removal steps, and thank the customer.",
    successCriteria: "Customer confirms understanding of closure steps; disposition closure_confirmed.",
    policy: COMMON_POLICY + " NOC is dispatched within 15 working days to the registered address (demo policy).",
    allowedHandoffs: ["meera"], eligible: (_c, l) => l.status === "closed" },
  { id: "foreclosure_quote", personaId: "rao", direction: "outbound", title: "Foreclosure quote explanation",
    goal: "Explain the foreclosure amount (outstanding principal) and next steps to pay and close.",
    successCriteria: "Customer understands the amount; payment link sent or callback scheduled.",
    policy: COMMON_POLICY + " Use only the outstanding amount from the account summary. No foreclosure fee on floating-rate loans (demo policy).",
    allowedHandoffs: ["meera"], eligible: (_c, l) => l.status === "foreclosure_requested" },
  { id: "escalated_complaint", personaId: "rao", direction: "outbound", title: "Escalated complaint callback",
    goal: "Take ownership of the escalated complaint, summarise it, and commit to a clear next step with a timeline.",
    successCriteria: "Ticket raised or updated and a callback scheduled.",
    policy: "Never promise compensation.", allowedHandoffs: ["meera"], eligible: any },
  { id: "bt_retention", personaId: "rao", direction: "outbound", title: "Balance-transfer retention",
    goal: "The customer wants to move their home loan to another lender. Understand why and offer a rate review callback.",
    successCriteria: "Reason captured and callback scheduled, or customer's decision respected.",
    policy: COMMON_POLICY + " Never disparage other lenders. Respect the customer's choice.",
    allowedHandoffs: ["meera"], eligible: (_c, l) => l.product === "home" && l.daysPastDue === 0 && l.status === "active" },
  { id: "restructure_outcome", personaId: "rao", direction: "outbound", title: "Restructuring review outcome",
    goal: "Explain that the restructuring request is under review and set expectations on next steps and documents.",
    successCriteria: "Customer understands next steps; callback scheduled.",
    policy: COMMON_POLICY + " Do not state approval; say the review team will confirm in writing.",
    allowedHandoffs: ["arjun"], eligible: (_c, l) => l.daysPastDue >= 15 },
  { id: "prelegal_notice", personaId: "rao", direction: "outbound", title: "Final pre-legal informational notice",
    goal: "Inform the customer factually that the account is seriously overdue, what the bank's formal process is, and what options remain to resolve it.",
    successCriteria: "Customer informed; promise to pay, callback or ticket recorded.",
    policy: COMMON_POLICY + " Facts and options only. No threats, no mention of police, family or employer.",
    collections: true, allowedHandoffs: ["arjun"], eligible: (_c, l) => l.daysPastDue >= 60 },

  // ---------- Greeter ----------
  { id: "helpline_inbound", personaId: "greeter", featured: true, direction: "inbound", title: "Helpline (inbound router)",
    goal: "Find out why the customer is calling and hand off to the right department: reminders/service → priya, payments, bounces, overdue, fraud → arjun, feedback/app help → meera, closure, foreclosure, complaints, escalations → rao.",
    successCriteria: "Correct handoff within two questions.",
    policy: "Don't discuss account details yourself; route instead.",
    allowedHandoffs: ["priya", "arjun", "meera", "rao"], eligible: any },
];

export function getScenario(id: string): Scenario {
  const s = SCENARIOS.find((x) => x.id === id);
  if (!s) throw new Error(`Unknown scenario ${id}`);
  return s;
}

export const scenariosFor = (personaId: PersonaId) => SCENARIOS.filter((s) => s.personaId === personaId);

/** When a handoff lands on a persona, pick a sensible scenario for it. */
export function defaultScenarioFor(personaId: PersonaId, reason = ""): Scenario {
  const r = reason.toLowerCase();
  const list = scenariosFor(personaId);
  const match = (id: string) => list.find((s) => s.id === id);
  if (personaId === "arjun") {
    if (/bounce|cheque|nach/.test(r)) return match("bounce_followup")!;
    if (/fraud|suspicious|transaction|block/.test(r)) return match("fraud_verification")!;
    if (/hardship|job|medical|lost/.test(r)) return match("hardship_restructure")!;
    return match("emi_overdue")!;
  }
  if (personaId === "rao") {
    if (/restructur|hardship/.test(r)) return match("restructure_outcome")!;
    if (/foreclos|prepay/.test(r)) return match("foreclosure_quote")!;
    if (/clos|noc|lien/.test(r)) return match("loan_closure")!;
    if (/transfer|move|other bank/.test(r)) return match("bt_retention")!;
    return match("escalated_complaint")!;
  }
  if (personaId === "meera") {
    if (/app|onboard/.test(r)) return match("app_onboarding")!;
    if (/complaint/.test(r)) return match("complaint_followup")!;
    return match("csat_survey")!;
  }
  if (personaId === "priya") {
    if (/kyc/.test(r)) return match("rekyc_due")!;
    if (/fd|fixed deposit|maturity/.test(r)) return match("fd_maturity")!;
    if (/card/.test(r)) return match("card_bill_reminder")!;
    return match("emi_due_reminder")!;
  }
  return list[0];
}

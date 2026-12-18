import { describe, expect, it } from "vitest";
import { createCallSession } from "@/lib/agent/session";
import { accountSummary, runTool, type ToolContext } from "@/lib/agent/tools";
import { getScenario } from "@/lib/personas/scenarios";
import { istDatePlus, memStore } from "./helpers";

async function ctxFor(scenarioId: string): Promise<ToolContext> {
  const store = memStore();
  const scenario = getScenario(scenarioId);
  const row = (await store.listCustomers()).find((r) => scenario.eligible(r.customer, r.loan))!;
  const { session } = await createCallSession(store, { mode: "text", scenarioId, customerId: row.customer.id });
  return { store, session, customer: row.customer, loan: row.loan, scenario };
}

describe("tools enforce rules in code", () => {
  it("verify_identity allows max 2 attempts", async () => {
    const c = await ctxFor("emi_overdue");
    expect((await runTool("verify_identity", { dob_year: 1900, mobile_last4: "0000" }, c)).result).toMatchObject({ verified: false, attempts_left: 1 });
    expect((await runTool("verify_identity", { dob_year: 1900, mobile_last4: "0000" }, c)).result).toMatchObject({ verified: false, attempts_left: 0 });
    const third = await runTool("verify_identity", { dob_year: c.customer!.dobYear, mobile_last4: c.customer!.mobileLast4 }, c);
    expect(third.ok).toBe(false);
    expect(c.session.identityVerified).toBe(false);
  });

  it("promise to pay: within 30 days and ≤ outstanding", async () => {
    const c = await ctxFor("emi_overdue");
    await runTool("verify_identity", { dob_year: c.customer!.dobYear, mobile_last4: c.customer!.mobileLast4 }, c);
    expect((await runTool("record_promise_to_pay", { date: istDatePlus(45), amount_inr: 100 }, c)).result).toMatchObject({ error: expect.stringContaining("30 days") });
    expect((await runTool("record_promise_to_pay", { date: istDatePlus(-2), amount_inr: 100 }, c)).ok).toBe(false);
    expect((await runTool("record_promise_to_pay", { date: istDatePlus(3), amount_inr: 999_999_999 }, c)).ok).toBe(false);
    const ok = await runTool("record_promise_to_pay", { date: istDatePlus(3), amount_inr: c.loan!.emiInr }, c);
    expect(ok.ok).toBe(true);
    expect(ok.chip).toMatch(/Promise to pay recorded: ₹/);
  });

  it("callback must be inside 08:00–19:00 IST", async () => {
    const c = await ctxFor("csat_survey");
    expect((await runTool("schedule_callback", { datetime_ist: `${istDatePlus(1)}T21:00`, reason: "x" }, c)).ok).toBe(false);
    expect((await runTool("schedule_callback", { datetime_ist: `${istDatePlus(1)}T11:00`, reason: "x" }, c)).ok).toBe(true);
  });

  it("payment link needs verification and creates a mock link", async () => {
    const c = await ctxFor("emi_overdue");
    expect((await runTool("send_payment_link", { amount_inr: 100 }, c)).result).toMatchObject({ error: "identity_not_verified" });
    await runTool("verify_identity", { dob_year: c.customer!.dobYear, mobile_last4: c.customer!.mobileLast4 }, c);
    expect((await runTool("send_payment_link", { amount_inr: c.loan!.emiInr }, c)).ok).toBe(true);
    expect((await c.store.sessionArtifacts(c.session.id)).paymentLinks[0].url).toMatch(/\/pay\/mock\//);
  });

  it("survey validates ranges", async () => {
    const c = await ctxFor("csat_survey");
    expect((await runTool("record_survey", { csat: 7, nps: 5 }, c)).ok).toBe(false);
    expect((await runTool("record_survey", { csat: 4, nps: 9 }, c)).ok).toBe(true);
  });

  it("handoffs only to allowed personas", async () => {
    const c = await ctxFor("csat_survey"); // meera → rao, priya
    expect((await runTool("handoff_to_persona", { persona_id: "arjun", reason: "x" }, c)).ok).toBe(false);
    expect((await runTool("handoff_to_persona", { persona_id: "rao", reason: "complaint" }, c)).ok).toBe(true);
  });

  it("rejects unknown tools and bad args", async () => {
    const c = await ctxFor("csat_survey");
    expect((await runTool("transfer_money", {}, c)).ok).toBe(false);
    expect((await runTool("record_survey", { csat: "abc" }, c)).ok).toBe(false);
  });

  it("account summary computes dues and closure steps", () => {
    const s = accountSummary({ id: "l", customerId: "c", product: "car", accountLast4: "1234", principalInr: 500000, outstandingInr: 0, emiInr: 10000, emiDueDay: 5, daysPastDue: 0, lastBounceDate: null, bounceChargeInr: 0, status: "closed", fdMaturityDate: null, kycDueDate: null }, "2027-01-10");
    expect(s.next_due_date).toBe("2027-02-05");
    expect(s.lien_removal).toMatch(/Form 35/);
    const o = accountSummary({ id: "l", customerId: "c", product: "personal", accountLast4: "1", principalInr: 1, outstandingInr: 1, emiInr: 5000, emiDueDay: 5, daysPastDue: 40, lastBounceDate: null, bounceChargeInr: 590, status: "overdue", fdMaturityDate: null, kycDueDate: null }, "2027-01-10");
    expect(o.total_due_now_inr).toBe(2 * 5000 + 590);
  });
});

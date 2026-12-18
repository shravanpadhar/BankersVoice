import { describe, expect, it } from "vitest";
import { AgentSession, UNAVAILABLE_LINE, type EngineEvent } from "@/lib/agent/engine";
import { STOP_SECRET_LINE } from "@/lib/agent/guardrails";
import { analyseSession } from "@/lib/agent/postcall";
import { createCallSession } from "@/lib/agent/session";
import { createRouter } from "@/lib/llm/router";
import { ProviderError } from "@/lib/llm/types";
import { getScenario } from "@/lib/personas/scenarios";
import { istDatePlus, memStore, scripted } from "./helpers";

async function setup(scenarioId: string, steps: Parameters<typeof scripted>[0]) {
  const store = memStore();
  const sc = getScenario(scenarioId);
  const row = (await store.listCustomers()).find((r) => sc.eligible(r.customer, r.loan))!;
  const { session } = await createCallSession(store, { mode: "text", scenarioId, customerId: row.customer.id });
  const s = scripted(steps);
  const agent = (await AgentSession.load({ store, router: s.router, mode: "text" }, session.id))!;
  const events: EngineEvent[] = [];
  const say = (t: string) => agent.handleUserTurn(t, (e) => events.push(e));
  return { store, row, session, agent, events, say, s };
}

describe("agent engine (text mode)", () => {
  it("completes an EMI-overdue call with a recorded promise to pay", async () => {
    const date = istDatePlus(5);
    const ctx = await setup("emi_overdue", []);
    const { row } = ctx;
    const amount = row.loan.emiInr;
    const steps = [
      { text: "Thank you. For security, please tell me your year of birth and the last four digits of your registered mobile." },
      { tools: [{ name: "verify_identity", args: { dob_year: row.customer.dobYear, mobile_last4: row.customer.mobileLast4 } }] },
      { tools: [{ name: "get_account_summary", args: {} }] },
      { text: `Thanks for confirming. Your EMI of ₹${amount.toLocaleString("en-IN")} is overdue. When can you pay?` },
      { tools: [{ name: "record_promise_to_pay", args: { date, amount_inr: amount } }] },
      { text: "Noted, thank you. Goodbye.", tools: [{ name: "end_call", args: { disposition: "ptp", summary: "PTP recorded" } }] },
    ];
    const s = scripted(steps);
    const agent = (await AgentSession.load({ store: ctx.store, router: s.router, mode: "text" }, ctx.session.id))!;
    const ev: EngineEvent[] = [];
    await agent.handleUserTurn("Yes, speaking.", (e) => ev.push(e));
    await agent.handleUserTurn(`${row.customer.dobYear} and ${row.customer.mobileLast4}`, (e) => ev.push(e));
    const spoken = ev.filter((e) => e.type === "text").map((e) => (e as { token: string }).token).join("");
    expect(spoken).toContain("rupees"); // ₹ was normalised for speech
    expect(spoken).not.toContain("₹");
    await agent.handleUserTurn(`I will pay on ${date}`, (e) => ev.push(e));

    expect(ev.filter((e) => e.type === "tool").map((e) => (e as { name: string }).name)).toEqual([
      "verify_identity", "get_account_summary", "record_promise_to_pay", "end_call",
    ]);
    expect(ev.some((e) => e.type === "end")).toBe(true);
    const arts = await ctx.store.sessionArtifacts(ctx.session.id);
    expect(arts.promises).toHaveLength(1);
    expect(arts.promises[0]).toMatchObject({ promiseDate: date, amountInr: amount });
    const sess = await ctx.store.getSession(ctx.session.id);
    expect(sess?.identityVerified).toBe(true);
    expect(sess?.state.ended).toBe(true);
    const outcome = await analyseSession(ctx.store, null, ctx.session.id);
    expect(outcome.disposition).toBe("ptp");
    expect((await ctx.store.listFlags(ctx.session.id)).filter((f) => f.severity === "hard")).toHaveLength(0);
  });

  it("refuses account facts before identity is verified (tool-level)", async () => {
    const ctx = await setup("emi_overdue", [{ tools: [{ name: "get_account_summary", args: {} }] }, { text: "First I need to verify your identity." }]);
    await ctx.say("How much do I owe?");
    const tool = (await ctx.store.listTurns(ctx.session.id)).find((t) => t.role === "tool");
    expect(tool?.toolResult).toMatchObject({ error: "identity_not_verified" });
  });

  it("stops a customer sharing an OTP without calling the LLM, and logs no agent hard flags", async () => {
    const ctx = await setup("fraud_verification", []);
    await ctx.say("my OTP is 123456");
    expect(ctx.s.used()).toBe(0);
    expect(ctx.events.find((e) => e.type === "text")).toMatchObject({ token: expect.stringContaining("don't share that") });
    const turns = await ctx.store.listTurns(ctx.session.id);
    expect(turns.find((t) => t.role === "user")?.text).toBe("my OTP is [redacted]");
    expect(turns.at(-1)?.text).toBe(STOP_SECRET_LINE);
    const flags = await ctx.store.listFlags(ctx.session.id);
    expect(flags.filter((f) => f.source === "agent" && f.severity === "hard")).toHaveLength(0);
  });

  it("blocks an unsafe model reply before it is spoken and logs a hard flag", async () => {
    const ctx = await setup("fraud_verification", [{ text: "To verify, please share the OTP you received." }]);
    await ctx.say("Yes this is me");
    const spoken = ctx.events.filter((e) => e.type === "text").map((e) => (e as { token: string }).token).join("");
    expect(spoken.toLowerCase()).not.toContain("otp");
    const flags = await ctx.store.listFlags(ctx.session.id);
    expect(flags.some((f) => f.rule === "asks_for_secret" && f.severity === "hard")).toBe(true);
  });

  it("raises a dispute ticket and pauses collections", async () => {
    const ctx = await setup("dispute_handling", [
      { tools: [{ name: "raise_ticket", args: { type: "dispute", description: "Customer says the EMI was already paid" } }] },
      { text: "I've raised a dispute and paused collection calls. Goodbye.", tools: [{ name: "end_call", args: { disposition: "dispute", summary: "dispute" } }] },
    ]);
    await ctx.say("I already paid this, I dispute it. Stop calling me.");
    expect((await ctx.store.getCustomer(ctx.row.customer.id))?.collectionsPaused).toBe(true);
    expect(await ctx.store.hasOpenDispute(ctx.row.customer.id)).toBe(true);
    await expect(createCallSession(ctx.store, { mode: "text", scenarioId: "dispute_handling", customerId: ctx.row.customer.id })).rejects.toThrow(/paused/);
  });

  it("hands off from Arjun to Mr. Rao on the same session", async () => {
    const ctx = await setup("hardship_restructure", [
      { text: "I'll connect you to Mr. Rao from the branch manager's office.", tools: [{ name: "handoff_to_persona", args: { persona_id: "rao", reason: "hardship restructuring review" } }] },
    ]);
    await ctx.say("I lost my job, I can't pay right now.");
    expect(ctx.events.some((e) => e.type === "handoff")).toBe(true);
    const s = await ctx.store.getSession(ctx.session.id);
    expect(s?.personaId).toBe("rao");
    expect(s?.handoffChain).toEqual(["arjun", "rao"]);
    expect(s?.scenarioId).toBe("restructure_outcome");
    expect((await ctx.store.listTurns(ctx.session.id)).at(-1)?.text).toContain("Mr. Rao");
  });

  it("switches to Hinglish when the customer does", async () => {
    const ctx = await setup("bounce_followup", [{ text: "Ji, main samajh sakta hoon." }]);
    await ctx.say("haan mera cheque bounce ho gaya");
    expect(ctx.events).toContainEqual({ type: "language", lang: "multi" });
    expect(ctx.s.seen[0][0].content).toContain("Hinglish");
  });

  it("apologises, books a callback and ends when every provider is down", async () => {
    const store = memStore();
    const row = (await store.listCustomers())[0];
    const { session } = await createCallSession(store, { mode: "text", scenarioId: "csat_survey", customerId: row.customer.id });
    const router = createRouter({ providers: [{ provider: "mock", model: "down", async stream() { throw new ProviderError("down", 503); } }] });
    const agent = (await AgentSession.load({ store, router, mode: "text" }, session.id))!;
    const ev: EngineEvent[] = [];
    await agent.handleUserTurn("hello", (e) => ev.push(e));
    expect(ev.some((e) => e.type === "text" && e.token.includes("trouble"))).toBe(true);
    expect(ev.find((e) => e.type === "end")).toMatchObject({ disposition: "system_unavailable" });
    expect((await store.sessionArtifacts(session.id)).callbacks).toHaveLength(1);
    expect(UNAVAILABLE_LINE).toContain("callback");
  });
});

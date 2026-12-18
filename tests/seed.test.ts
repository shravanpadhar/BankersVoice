import { describe, expect, it } from "vitest";
import { generatePortfolio } from "@/lib/db/seedData";
import { SCENARIOS } from "@/lib/personas/scenarios";

describe("synthetic portfolio", () => {
  const { customers, loans } = generatePortfolio();
  it("is deterministic", () => {
    expect(generatePortfolio().customers[0].id).toBe(customers[0].id);
  });
  it("has ~60 customers, one loan each, INR amounts", () => {
    expect(customers).toHaveLength(60);
    expect(loans).toHaveLength(60);
    expect(loans.every((l) => l.principalInr > 0 && Number.isInteger(l.emiInr))).toBe(true);
  });
  it.each(SCENARIOS.map((s) => [s.id, s] as const))("scenario %s has ≥ 3 eligible customers", (_id, s) => {
    const n = customers.filter((c) => s.eligible(c, loans.find((l) => l.customerId === c.id)!)).length;
    expect(n).toBeGreaterThanOrEqual(3);
  });
});

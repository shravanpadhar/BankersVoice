import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { scoreRaw, type PropensityModel } from "@/lib/scoring/propensity";

const file = path.join(process.cwd(), "data", "exports", "propensity_model.json");
const model: PropensityModel | null = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null;

describe("propensity scorer", () => {
  it("is a standardised logistic regression", () => {
    const m: PropensityModel = { features: ["a", "b"], means: [1, 2], stds: [1, 2], coef: [0.5, -1], intercept: 0.1 };
    const z = 0.1 + 0.5 * ((3 - 1) / 1) - 1 * ((4 - 2) / 2);
    expect(scoreRaw(m, [3, 4])).toBeCloseTo(1 / (1 + Math.exp(-z)), 10);
  });
  it.skipIf(!model || model.placeholder || !model.examples?.length)("matches the notebook's exported examples", () => {
    for (const ex of model!.examples!) expect(scoreRaw(model!, ex.x)).toBeCloseTo(ex.p, 6);
  });
});

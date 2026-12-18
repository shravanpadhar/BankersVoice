import type { Customer, Loan } from "../types";

/**
 * Logistic-regression propensity-to-pay scorer. Coefficients come from
 * notebooks/02_propensity_model.ipynb → data/exports/propensity_model.json.
 */
export interface PropensityModel {
  placeholder?: boolean;
  features: string[];
  means: number[];
  stds: number[];
  coef: number[];
  intercept: number;
  roc_auc?: number;
  pr_auc?: number;
  examples?: { x: number[]; p: number }[];
}

export function scoreRaw(model: PropensityModel, x: number[]): number {
  let z = model.intercept;
  for (let i = 0; i < model.features.length; i++) {
    const std = model.stds[i] || 1;
    z += model.coef[i] * ((x[i] - model.means[i]) / std);
  }
  return 1 / (1 + Math.exp(-z));
}

/** Maps a synthetic Nova customer onto the "Give Me Some Credit" feature space (approximate). */
export function featuresFor(model: PropensityModel, c: Customer, l: Loan): number[] {
  const age = new Date().getUTCFullYear() - c.dobYear;
  const util = l.principalInr ? Math.min(1.5, l.outstandingInr / l.principalInr) : 0;
  const map: Record<string, number> = {
    RevolvingUtilizationOfUnsecuredLines: l.product === "card" ? util : util * 0.5,
    age,
    "NumberOfTime30-59DaysPastDueNotWorse": l.daysPastDue >= 30 && l.daysPastDue < 60 ? 1 : 0,
    DebtRatio: Math.min(2, (l.emiInr * 12) / Math.max(1, l.principalInr / 3)),
    MonthlyIncome: c.segment === "student" ? 15000 : c.segment === "senior-citizen" ? 30000 : 60000,
    NumberOfOpenCreditLinesAndLoans: 3,
    NumberOfTimes90DaysLate: l.daysPastDue >= 90 ? 1 : 0,
    NumberRealEstateLoansOrLines: l.product === "home" ? 1 : 0,
    "NumberOfTime60-89DaysPastDueNotWorse": l.daysPastDue >= 60 && l.daysPastDue < 90 ? 1 : 0,
    NumberOfDependents: 1,
  };
  return model.features.map((f) => map[f] ?? 0);
}

/** Probability the customer pays (1 − P(serious delinquency)). */
export function propensityToPay(model: PropensityModel, c: Customer, l: Loan): number {
  return 1 - scoreRaw(model, featuresFor(model, c, l));
}

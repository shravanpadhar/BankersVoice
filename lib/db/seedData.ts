import type { Customer, Loan, Language } from "../types";

/** Deterministic synthetic portfolio: same output every run, so memory store and Neon match. */
function prng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function uuidFrom(rand: () => number): string {
  const h = Array.from({ length: 32 }, () => Math.floor(rand() * 16).toString(16));
  h[12] = "4";
  h[16] = ((parseInt(h[16], 16) & 0x3) | 0x8).toString(16);
  const s = h.join("");
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`;
}

const FIRST = [
  "Aarav", "Vivaan", "Aditya", "Rohan", "Karan", "Siddharth", "Rahul", "Vikram", "Arjun", "Manish",
  "Ananya", "Diya", "Priyanka", "Sneha", "Kavya", "Pooja", "Neha", "Lakshmi", "Meenakshi", "Fatima",
  "Imran", "Harpreet", "Gurpreet", "Suresh", "Ramesh", "Deepa", "Anjali", "Nikhil", "Tanvi", "Farhan",
];
const LAST = [
  "Sharma", "Verma", "Iyer", "Nair", "Reddy", "Patel", "Shah", "Gupta", "Singh", "Kulkarni",
  "Deshpande", "Banerjee", "Chatterjee", "Menon", "Rao", "Khan", "Joshi", "Mehta", "Pillai", "Gill",
];

type Profile =
  | "due_soon" | "card_current" | "card_overdue" | "dpd_bounce" | "dpd_mid" | "dpd_severe"
  | "closed" | "foreclosure" | "fd_maturing" | "kyc_due" | "new_loan" | "home_low_risk";

const PROFILES: Profile[] = [
  "due_soon", "card_current", "card_overdue", "dpd_bounce", "dpd_mid", "dpd_severe",
  "closed", "foreclosure", "fd_maturing", "kyc_due", "new_loan", "home_low_risk",
];

const round = (n: number, to = 50) => Math.round(n / to) * to;

function addDays(base: Date, days: number): string {
  const d = new Date(base.getTime() + days * 86400000);
  return d.toISOString().slice(0, 10);
}

export function generatePortfolio(count = 60, seed = 42, today = new Date()): { customers: Customer[]; loans: Loan[] } {
  const rand = prng(seed);
  const pick = <T,>(a: T[]) => a[Math.floor(rand() * a.length)];
  const int = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));
  const customers: Customer[] = [];
  const loans: Loan[] = [];

  for (let i = 0; i < count; i++) {
    const profile = PROFILES[i % PROFILES.length];
    const id = uuidFrom(rand);
    const mobileLast4 = String(int(1000, 9999));
    const lang: Language = i % 3 === 0 ? "multi" : i % 7 === 0 ? "hi-IN" : "en-IN";
    let product: Loan["product"] = pick(["home", "car", "personal"] as const);
    if (profile === "card_current" || profile === "card_overdue") product = "card";
    if (profile === "home_low_risk") product = "home";

    const principal =
      product === "home" ? round(int(1500000, 9000000), 10000)
      : product === "car" ? round(int(400000, 1500000), 5000)
      : product === "personal" ? round(int(100000, 800000), 5000)
      : round(int(50000, 300000), 5000);
    const tenureMonths = product === "home" ? 240 : product === "car" ? 60 : product === "personal" ? 36 : 12;
    const emi = product === "card" ? round(principal * 0.05, 10) : round((principal * 1.35) / tenureMonths, 10);

    let dpd = 0;
    let status: Loan["status"] = "active";
    let outstanding = round(principal * (0.3 + rand() * 0.6), 10);
    let lastBounce: string | null = null;
    let bounceCharge = 0;
    let fd: string | null = null;
    let kyc: string | null = null;
    let riskScore = 0.15 + rand() * 0.3;

    switch (profile) {
      case "card_overdue": dpd = int(3, 28); status = "overdue"; riskScore = 0.5 + rand() * 0.3; break;
      case "dpd_bounce": dpd = int(2, 14); status = "overdue"; lastBounce = addDays(today, -dpd); bounceCharge = 590; riskScore = 0.45 + rand() * 0.3; break;
      case "dpd_mid": dpd = int(15, 30); status = "overdue"; lastBounce = addDays(today, -dpd); bounceCharge = 590; riskScore = 0.6 + rand() * 0.25; break;
      case "dpd_severe": dpd = int(60, 90); status = "overdue"; bounceCharge = 1180; riskScore = 0.8 + rand() * 0.15; break;
      case "closed": status = "closed"; outstanding = 0; riskScore = 0.05 + rand() * 0.1; break;
      case "foreclosure": status = "foreclosure_requested"; break;
      case "fd_maturing": fd = addDays(today, int(5, 25)); break;
      case "kyc_due": kyc = addDays(today, int(3, 28)); break;
      case "new_loan": outstanding = round(principal * (0.96 + rand() * 0.04), 10); break;
      case "home_low_risk": riskScore = 0.05 + rand() * 0.1; break;
      default: break;
    }
    const riskBand: Customer["riskBand"] = riskScore < 0.3 ? "low" : riskScore < 0.6 ? "med" : "high";
    customers.push({
      id,
      fullName: `${FIRST[(i * 7 + int(0, 2)) % FIRST.length]} ${pick(LAST)}`,
      preferredLanguage: lang,
      phoneMasked: `+91 XXXXX X${mobileLast4}`,
      dobYear: int(1958, 2000),
      mobileLast4,
      segment: pick(["salaried", "self-employed", "salaried", "senior-citizen", "student"]),
      riskScore: Math.round(riskScore * 1000) / 1000,
      riskBand,
      collectionsPaused: false,
    });
    loans.push({
      id: uuidFrom(rand),
      customerId: id,
      product,
      accountLast4: String(int(1000, 9999)),
      principalInr: principal,
      outstandingInr: outstanding,
      emiInr: emi,
      emiDueDay: pick([1, 5, 7, 10, 15]),
      daysPastDue: dpd,
      lastBounceDate: lastBounce,
      bounceChargeInr: bounceCharge,
      status,
      fdMaturityDate: fd,
      kycDueDate: kyc,
    });
  }
  return { customers, loans };
}

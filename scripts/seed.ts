/**
 * Loads synthetic customers + loans into Neon. Uses data/exports/customers_demo.json (Kaggle
 * notebook 01) when present, otherwise the deterministic generator in lib/db/seedData.ts.
 *   npm run seed            (reads DATABASE_URL from .env.local / env)
 */
import { config } from "dotenv";
config({ path: ".env.local" });
config();
import { existsSync, readFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "../lib/db/schema";
import { generatePortfolio } from "../lib/db/seedData";
import type { Customer, Loan } from "../lib/types";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set (put it in .env.local)");
  const db = drizzle(neon(url), { schema });

  let data: { customers: Customer[]; loans: Loan[] } = generatePortfolio();
  const kaggle = "data/exports/customers_demo.json";
  if (existsSync(kaggle)) {
    data = JSON.parse(readFileSync(kaggle, "utf8"));
    console.log(`Using ${kaggle} (${data.customers.length} customers)`);
  } else {
    console.log(`Using built-in generator (${data.customers.length} customers)`);
  }

  for (const c of data.customers) {
    await db.insert(schema.customers).values(c).onConflictDoNothing();
  }
  for (const l of data.loans) {
    await db.insert(schema.loans).values(l).onConflictDoNothing();
  }
  console.log(`Seeded ${data.customers.length} customers and ${data.loans.length} loans.`);
}

main().catch((e) => { console.error(e.message); process.exit(1); });

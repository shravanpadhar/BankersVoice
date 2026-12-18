import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";
import { getConfig } from "../config";

export type Db = ReturnType<typeof drizzle<typeof schema>>;
let db: Db | null = null;

/** Returns null when DATABASE_URL is unset: the app then uses the in-memory store (dev only). */
export function getDb(): Db | null {
  const url = getConfig().DATABASE_URL;
  if (!url) return null;
  if (!db) db = drizzle(neon(url), { schema });
  return db;
}

import { getDb } from "./client";
import { createMemoryStore } from "./memoryStore";
import { createPgStore } from "./pgStore";
import type { Store } from "./store";

const g = globalThis as unknown as { __bvStore?: Store };

/** Postgres when DATABASE_URL is set, otherwise a process-local memory store (dev/test only). */
export function getStore(): Store {
  if (g.__bvStore) return g.__bvStore;
  const db = getDb();
  g.__bvStore = db ? createPgStore(db) : createMemoryStore();
  return g.__bvStore;
}

export function setStoreForTests(s: Store | undefined) {
  g.__bvStore = s;
}
export type { Store };

import { createHash } from "node:crypto";
import type { Store } from "../db/store";
import { istParts } from "../agent/guardrails";

export function clientIp(headers: Headers): string {
  return (headers.get("x-forwarded-for")?.split(",")[0] ?? headers.get("x-real-ip") ?? "0.0.0.0").trim();
}

export function hashIp(ip: string, salt = "dev-salt"): string {
  return createHash("sha256").update(`${salt}:${ip}`).digest("hex").slice(0, 32);
}

export type LimitResult = { ok: true; used: number } | { ok: false; reason: "per_ip" | "global"; used: number };

/**
 * Daily voice-call budget: PER_IP_DAILY_CALLS per hashed IP and DAILY_CALL_LIMIT globally.
 * Counts are checked before incrementing, so the (limit+1)th call is refused.
 */
export async function consumeCall(store: Store, ipHash: string, perIp: number, global: number, now = new Date()): Promise<LimitResult> {
  const day = istParts(now).dateIso;
  const [u, total] = await Promise.all([store.getUsage(ipHash, day), store.totalCallsOn(day)]);
  if (u.calls >= perIp) return { ok: false, reason: "per_ip", used: u.calls };
  if (total >= global) return { ok: false, reason: "global", used: total };
  const used = await store.incrementUsage(ipHash, day, "calls");
  return { ok: true, used };
}

/** Text sessions are cheap but still capped to protect free LLM quotas. */
export async function consumeTextSession(store: Store, ipHash: string, perIp = 30, now = new Date()): Promise<LimitResult> {
  const day = istParts(now).dateIso;
  const u = await store.getUsage(ipHash, day);
  if (u.textSessions >= perIp) return { ok: false, reason: "per_ip", used: u.textSessions };
  return { ok: true, used: await store.incrementUsage(ipHash, day, "textSessions") };
}

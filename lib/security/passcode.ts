import { createHash, timingSafeEqual } from "node:crypto";

/** Constant-time compare (hashing first so lengths match). */
export function passcodeMatches(given: string | null | undefined, expected: string | undefined): boolean {
  if (!expected || !given) return false;
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

export function isAllowedDialNumber(num: string, allowlist: string[]): boolean {
  const n = num.replace(/[\s()-]/g, "");
  if (!/^\+[1-9]\d{6,14}$/.test(n)) return false;
  return allowlist.map((x) => x.replace(/[\s()-]/g, "")).includes(n);
}

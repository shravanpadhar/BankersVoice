import { createHmac, timingSafeEqual } from "node:crypto";

export interface StPayload { sid: string; exp: number; [k: string]: unknown }

const b64 = (b: Buffer | string) => Buffer.from(b).toString("base64url");

/** Short-lived HMAC token: base64url(json).base64url(sig). Used on the relay WS URL and for text sessions. */
export function signToken(payload: Omit<StPayload, "exp">, secret: string, ttlSeconds = 300, now = Date.now()): string {
  const body = b64(JSON.stringify({ ...payload, exp: Math.floor(now / 1000) + ttlSeconds }));
  const sig = b64(createHmac("sha256", secret).update(body).digest());
  return `${body}.${sig}`;
}

export function verifyToken(token: string | null | undefined, secret: string, now = Date.now()): StPayload | null {
  if (!token || typeof token !== "string") return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expected = createHmac("sha256", secret).update(body).digest();
  const given = Buffer.from(sig, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as StPayload;
    if (typeof p.exp !== "number" || p.exp * 1000 < now || typeof p.sid !== "string") return null;
    return p;
  } catch {
    return null;
  }
}

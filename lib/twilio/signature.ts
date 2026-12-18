import twilio from "twilio";
import { getConfig } from "../config";

/**
 * Validates X-Twilio-Signature using PUBLIC_BASE_URL + path + query (not req.url, which can differ
 * behind Vercel's proxy). Returns the parsed form params when valid, otherwise null.
 */
export async function readTwilioForm(req: Request): Promise<{ ok: boolean; params: Record<string, string> }> {
  const cfg = getConfig();
  const form = await req.formData().catch(() => null);
  const params: Record<string, string> = {};
  form?.forEach((v, k) => { params[k] = String(v); });
  const sig = req.headers.get("x-twilio-signature");
  const u = new URL(req.url);
  const url = `${(cfg.PUBLIC_BASE_URL ?? u.origin).replace(/\/$/, "")}${u.pathname}${u.search}`;
  const ok = validateSignature(cfg.TWILIO_AUTH_TOKEN, sig, url, params);
  return { ok, params };
}

export function validateSignature(authToken: string | undefined, signature: string | null, url: string, params: Record<string, string>): boolean {
  if (!authToken || !signature) return false;
  try {
    return twilio.validateRequest(authToken, signature, url, params);
  } catch {
    return false;
  }
}

export const forbidden = () => new Response("Forbidden", { status: 403 });

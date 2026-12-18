/** Cloudflare Turnstile server check. Skipped (returns true) when TURNSTILE_SECRET_KEY is unset. */
export async function verifyTurnstile(token: string | undefined | null, secret: string | undefined, ip?: string): Promise<boolean> {
  if (!secret) return true;
  if (!token) return false;
  try {
    const body = new URLSearchParams({ secret, response: token });
    if (ip) body.set("remoteip", ip);
    const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body });
    const j = (await r.json()) as { success?: boolean };
    return !!j.success;
  } catch {
    return false;
  }
}

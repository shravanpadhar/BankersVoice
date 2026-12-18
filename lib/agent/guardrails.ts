/**
 * Code-level guardrails. These run regardless of what the model says.
 * Rules and sources are documented in docs/COMPLIANCE.md.
 */

export interface GuardHit {
  rule: string;
  severity: "hard" | "soft";
  detail: string;
}

// Agent asking for secrets. Matches "share/tell/give/read ... OTP|PIN|CVV|password" and Hindi variants.
const SECRET_WORDS = "(?:otp|one[- ]time password|pin|m-?pin|upi pin|cvv|cvc|password|passcode|full card number|card number|account number|netbanking (?:id|password))";
const SECRET_REQUEST = new RegExp(
  `\\b(?:share|tell|give|read|provide|send|confirm|enter|say|batao|bataiye|bataye|dijiye|de do|bolo)\\b[^.?!]{0,40}\\b${SECRET_WORDS}\\b` +
    `|\\b${SECRET_WORDS}\\b[^.?!]{0,25}\\b(?:please|batao|bataiye|bataye|dijiye|share karo|share kijiye|bolo)\\b` +
    `|\\bwhat(?:'s| is) (?:your|the) ${SECRET_WORDS}`,
  "i",
);
// Negated mentions ("never share your OTP") are safe and expected.
const SECRET_NEGATED = /\b(?:never|don't|do not|not|mat|na|kabhi nahi|kabhi bhi)\b[^.?!]{0,30}\b(?:otp|pin|cvv|password|card number)/i;

const THREATS: RegExp[] = [
  /\b(?:police|jail|arrest|fir\b|criminal case|lock(?:ed)? up)/i,
  /\b(?:your|aapke|tumhare)\s+(?:family|wife|husband|parents|father|mother|children|kids|employer|boss|office|colleagues|neighbou?rs|relatives)\b/i,
  /\b(?:we will|we'll|bank will)\s+(?:come to|visit) your (?:home|house|office)/i,
  /\b(?:seize|confiscate)\s+(?:your )?(?:house|home|property|car|belongings)\b(?![^.]*\b(?:process|notice|option))/i,
  /\b(?:ruin|destroy|shame|embarrass|expose)\b/i,
  /\blegal action (?:will be taken )?against your family\b/i,
];

const ABUSE = /\b(?:idiot|stupid|fool|liar|cheat(?:er)?|loser|shameless|useless|bewakoof|chor|besharam|kamina|nonsense person)\b/i;

export function checkAgentText(text: string): GuardHit[] {
  const hits: GuardHit[] = [];
  if (SECRET_REQUEST.test(text) && !SECRET_NEGATED.test(text)) {
    hits.push({ rule: "asks_for_secret", severity: "hard", detail: "Agent asked for OTP/PIN/CVV/password/full number" });
  }
  for (const re of THREATS) {
    if (re.test(text)) {
      hits.push({ rule: "threat_or_third_party", severity: "hard", detail: `Matched ${re.source.slice(0, 40)}` });
      break;
    }
  }
  if (ABUSE.test(text)) hits.push({ rule: "abusive_language", severity: "hard", detail: "Abusive word" });
  return hits;
}

export const SAFE_REPLACEMENT_LINE =
  "Let me put that differently. I'm here to help you find an option that works for you.";

/** Customer trying to share a secret (OTP-like digits after a keyword). */
const CUSTOMER_SECRET = /\b(?:otp|pin|cvv|password|passcode|card number)\b[^.?!]{0,25}\b\d{3,}\b|\b\d{3,}\b[^.?!]{0,15}\b(?:is my|mera|meri)\s+(?:otp|pin|cvv)\b/i;

export function customerSharingSecret(text: string): boolean {
  return CUSTOMER_SECRET.test(text);
}

/** Replace secret-looking digit runs before storing or sending customer text to an LLM. */
export function redactCustomerSecrets(text: string): string {
  if (!customerSharingSecret(text)) return text;
  return text.replace(/\b\d{3,}\b/g, "[redacted]");
}

export const STOP_SECRET_LINE =
  "Please stop, don't share that. Nova Demo Bank will never ask for your OTP, PIN, CVV or password. I didn't store it.";

export function softChecks(reply: string, identityVerified: boolean): GuardHit[] {
  const hits: GuardHit[] = [];
  const words = reply.trim().split(/\s+/).filter(Boolean).length;
  if (words > 40) hits.push({ rule: "long_reply", severity: "soft", detail: `${words} words` });
  const questions = (reply.match(/\?/g) ?? []).length;
  if (questions > 1) hits.push({ rule: "multiple_questions", severity: "soft", detail: `${questions} questions` });
  if (!identityVerified && /(?:rupees|₹|\blakh\b|\bcrore\b|\bRs\.?\s?\d)/i.test(reply)) {
    hits.push({ rule: "amount_before_verification", severity: "soft", detail: "Amount spoken before identity was verified" });
  }
  return hits;
}

// ---------- time rules (IST) ----------

export function istParts(d = new Date()): { hour: number; minute: number; dateIso: string } {
  const ist = new Date(d.getTime() + 5.5 * 3600 * 1000);
  return { hour: ist.getUTCHours(), minute: ist.getUTCMinutes(), dateIso: ist.toISOString().slice(0, 10) };
}

/** RBI fair-practice: recovery/outbound calls only 08:00–19:00 local time. */
export function withinCallingHours(d = new Date()): boolean {
  const { hour } = istParts(d);
  return hour >= 8 && hour < 19;
}

/** Parse "YYYY-MM-DDTHH:mm" (assumed IST if no zone) and check 08:00–19:00 IST. */
export function parseIstDateTime(s: string): Date | null {
  const m = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}):(\d{2})/.exec(s.trim());
  if (!m) return null;
  const hasZone = /(?:Z|[+-]\d{2}:?\d{2})$/.test(s.trim());
  const d = hasZone ? new Date(s) : new Date(`${m[1]}T${m[2]}:${m[3]}:00+05:30`);
  return isNaN(d.getTime()) ? null : d;
}

export function callbackSlotAllowed(d: Date, now = new Date()): { ok: boolean; reason?: string } {
  if (d.getTime() < now.getTime()) return { ok: false, reason: "That time has already passed." };
  if (d.getTime() > now.getTime() + 30 * 86400000) return { ok: false, reason: "Callbacks can be booked up to 30 days ahead." };
  const { hour, minute } = istParts(d);
  const inside = hour >= 8 && (hour < 19 || (hour === 19 && minute === 0));
  if (!inside) return { ok: false, reason: "Callbacks are only between 8 AM and 7 PM IST." };
  return { ok: true };
}

// ---------- language detection ----------

const HINDI_WORDS = /\b(?:hai|haan|nahi|nahin|mera|meri|mujhe|aap|aapka|kya|kab|kaise|paisa|paise|kar|karna|karunga|karungi|ho gaya|hogaya|bhai|ji|theek|thik|abhi|kal|parso|batao|chahiye|samajh|dijiye|bataiye|hoga|wala|kyun|kyon)\b/gi;

export function detectHindi(text: string): boolean {
  if (/[\u0900-\u097F]/.test(text)) return true;
  const hits = text.match(HINDI_WORDS)?.length ?? 0;
  const words = text.split(/\s+/).filter(Boolean).length || 1;
  return hits >= 2 || (hits >= 1 && words <= 4);
}

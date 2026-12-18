/**
 * Speech normalisation for Indian English TTS. Everything the agent says passes through here.
 */
const ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
  "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const ORD_SPECIAL: Record<number, string> = { 1: "first", 2: "second", 3: "third", 5: "fifth", 8: "eighth", 9: "ninth", 12: "twelfth" };

function below100(n: number): string {
  if (n < 20) return ONES[n];
  const t = TENS[Math.floor(n / 10)];
  return n % 10 ? `${t}-${ONES[n % 10]}` : t;
}
function below1000(n: number): string {
  const h = Math.floor(n / 100);
  const r = n % 100;
  if (!h) return below100(r);
  return r ? `${ONES[h]} hundred ${below100(r)}` : `${ONES[h]} hundred`;
}

/** Indian numbering: crore (10^7), lakh (10^5), thousand. */
export function numberToIndianWords(num: number): string {
  if (!Number.isFinite(num)) return String(num);
  if (num < 0) return "minus " + numberToIndianWords(-num);
  const n = Math.floor(num);
  if (n === 0) return "zero";
  const parts: string[] = [];
  const crore = Math.floor(n / 1e7);
  const lakh = Math.floor((n % 1e7) / 1e5);
  const thousand = Math.floor((n % 1e5) / 1e3);
  const rest = n % 1000;
  if (crore) parts.push(`${crore >= 1000 ? numberToIndianWords(crore) : below1000(crore)} crore`);
  if (lakh) parts.push(`${below100(lakh)} lakh`);
  if (thousand) parts.push(`${below100(thousand)} thousand`);
  if (rest) parts.push(below1000(rest));
  return parts.join(" ");
}

export function inrToWords(amount: number): string {
  const rupees = Math.floor(amount);
  const paise = Math.round((amount - rupees) * 100);
  let s = `${numberToIndianWords(rupees)} ${rupees === 1 ? "rupee" : "rupees"}`;
  if (paise) s += ` and ${numberToIndianWords(paise)} paise`;
  return s;
}

export function ordinal(n: number): string {
  if (ORD_SPECIAL[n]) return ORD_SPECIAL[n];
  if (n < 20) return ONES[n] + "th";
  const t = Math.floor(n / 10);
  const o = n % 10;
  if (!o) return TENS[t].replace(/y$/, "ieth");
  return `${TENS[t]}-${ORD_SPECIAL[o] ?? ONES[o] + "th"}`;
}

/** 2027-01-05 → "the fifth of January" */
export function dateToWords(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  const month = MONTHS[parseInt(m[2], 10) - 1];
  if (!month) return iso;
  return `the ${ordinal(parseInt(m[3], 10))} of ${month}`;
}

export function digitsToWords(d: string): string {
  return d.split("").filter((c) => /\d/.test(c)).map((c) => ONES[parseInt(c, 10)]).join(" ");
}

const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu;

export interface SpeechOptions {
  spellEmi?: boolean;
  /** In Hindi mode keep the digits/number words the customer used: only strip formatting. */
  hindiMode?: boolean;
}

export function normaliseForSpeech(input: string, opts: SpeechOptions = {}): string {
  let s = input;
  // markdown & bracket junk
  s = s.replace(/```[\s\S]*?```/g, " ");
  s = s.replace(/\*\*|__|`|#+\s|^\s*[-*•]\s+/gm, "");
  s = s.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
  s = s.replace(/[()[\]{}<>]/g, " ");
  s = s.replace(EMOJI, "");

  // account refs: "ending in 4321", "XXXX4321", "a/c 4321"
  s = s.replace(/\b(?:ending(?: in| with)?|a\/c|account(?: no\.?)?)\s*(?:no\.?\s*)?[xX*]*(\d{4})\b/gi, (_m, d) => `ending in ${digitsToWords(d)}`);
  s = s.replace(/[xX*]{4,}(\d{4})\b/g, (_m, d) => `ending in ${digitsToWords(d)}`);

  // ISO dates
  s = s.replace(/\b(\d{4}-\d{2}-\d{2})\b/g, (_m, d) => dateToWords(d));

  if (!opts.hindiMode) {
    // ₹1,25,000.50 / Rs. 1,25,000 / INR 125000 / 125000 rupees
    s = s.replace(/(?:₹|\bRs\.?|\bINR)\s?(\d[\d,]*(?:\.\d{1,2})?)(?:\s*\/-)?/gi, (_m, n) => inrToWords(parseFloat(n.replace(/,/g, ""))));
    s = s.replace(/\b(\d[\d,]*(?:\.\d{1,2})?)\s*(?:rupees|rs\b)/gi, (_m, n) => inrToWords(parseFloat(n.replace(/,/g, ""))));
    // percentages
    s = s.replace(/(\d+(?:\.\d+)?)\s?%/g, (_m, n) => `${n} percent`);
  } else {
    s = s.replace(/₹\s?/g, "").replace(/\bRs\.?\s?/gi, "");
  }
  if (opts.spellEmi) s = s.replace(/\bEMIs?\b/g, (m) => (m.endsWith("s") ? "E M Is" : "E M I"));
  s = s.replace(/&/g, " and ");
  return s.replace(/[ \t]+/g, " ").replace(/\s+([.,!?])/g, "$1").trim();
}

/**
 * Buffers streamed tokens and releases chunks at punctuation or every ~8 words, so TTS
 * gets natural phrases and the guardrail filter sees whole clauses.
 */
export class SpeechChunker {
  private buf = "";
  constructor(private maxWords = 8) {}
  push(token: string): string[] {
    this.buf += token;
    const out: string[] = [];
    for (;;) {
      const re = /[.!?;:,।](?=\s)/g;
      let m: RegExpExecArray | null;
      let cut = -1;
      while ((m = re.exec(this.buf))) {
        const before = this.buf.slice(0, m.index + 1);
        // don't split after abbreviations like "Rs." "Mr." "Dr." "No."
        if (/\b(?:Rs|Mr|Mrs|Dr|No|Ms|a\/c)\.$/i.test(before)) continue;
        cut = m.index + 1;
        break;
      }
      if (cut > 0) {
        out.push(this.buf.slice(0, cut));
        this.buf = this.buf.slice(cut);
        continue;
      }
      const words = this.buf.trim().split(/\s+/);
      if (words.length > this.maxWords && /\s$/.test(this.buf)) {
        out.push(this.buf);
        this.buf = "";
      }
      break;
    }
    return out.filter((c) => c.trim());
  }
  flush(): string {
    const b = this.buf;
    this.buf = "";
    return b;
  }
}

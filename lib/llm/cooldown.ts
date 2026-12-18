export interface CooldownStore {
  get(provider: string, model: string): Promise<Date | null>;
  set(provider: string, model: string, until: Date): Promise<void>;
}

/** In-memory map in front of an optional shared store (provider_cooldowns table). */
export function createCooldowns(shared?: CooldownStore): CooldownStore & { isCooling(p: string, m: string): Promise<boolean> } {
  const local = new Map<string, number>();
  const key = (p: string, m: string) => `${p}|${m}`;
  return {
    async get(p, m) {
      const l = local.get(key(p, m));
      if (l && l > Date.now()) return new Date(l);
      if (shared) {
        try {
          const d = await shared.get(p, m);
          if (d && d.getTime() > Date.now()) {
            local.set(key(p, m), d.getTime());
            return d;
          }
        } catch { /* shared store optional */ }
      }
      return null;
    },
    async set(p, m, until) {
      local.set(key(p, m), until.getTime());
      if (shared) await shared.set(p, m, until).catch(() => undefined);
    },
    async isCooling(p, m) {
      return (await this.get(p, m)) !== null;
    },
  };
}

/** Reads retry-after / x-ratelimit-reset-* headers. Groq uses durations like "2m59.56s" or "7.66s". */
export function parseRetryAfter(headers: Record<string, string | null | undefined>): number {
  const ra = headers["retry-after"];
  if (ra) {
    const n = Number(ra);
    if (Number.isFinite(n)) return n * 1000;
    const d = Date.parse(ra);
    if (!isNaN(d)) return Math.max(0, d - Date.now());
  }
  for (const k of ["x-ratelimit-reset-requests", "x-ratelimit-reset-tokens", "x-ratelimit-reset"]) {
    const v = headers[k];
    if (v) {
      const ms = parseDuration(v);
      if (ms !== null) return ms;
    }
  }
  return 60_000;
}

export function parseDuration(v: string): number | null {
  const s = v.trim();
  if (/^\d+(\.\d+)?$/.test(s)) return parseFloat(s) * 1000;
  const re = /(\d+(?:\.\d+)?)(ms|h|m|s)/g;
  let total = 0;
  let matched = false;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) {
    matched = true;
    const n = parseFloat(m[1]);
    total += m[2] === "h" ? n * 3600000 : m[2] === "m" ? n * 60000 : m[2] === "s" ? n * 1000 : n;
  }
  return matched ? total : null;
}

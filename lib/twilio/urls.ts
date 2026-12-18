import { getConfig } from "../config";

export function baseUrl(req?: Request): string {
  const cfg = getConfig();
  return (cfg.PUBLIC_BASE_URL ?? (req ? new URL(req.url).origin : "http://localhost:3000")).replace(/\/$/, "");
}

/** wss URL for ConversationRelay: RELAY_WS_URL (HF fallback) or this app's /api/relay. */
export function relayWsUrl(st: string, req?: Request): string {
  const cfg = getConfig();
  const base = cfg.RELAY_WS_URL ?? baseUrl(req).replace(/^http/, "ws") + "/api/relay";
  return `${base}${base.includes("?") ? "&" : "?"}st=${encodeURIComponent(st)}`;
}

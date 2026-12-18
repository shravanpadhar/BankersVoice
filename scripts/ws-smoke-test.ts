/**
 * Fakes Twilio ConversationRelay against the deployed /api/relay:
 *   1. creates a session via /api/chat (start), 2. signs a relay `st` with SESSION_SIGNING_SECRET
 *   (must equal the deployment's), 3. sends setup + prompt, 4. asserts text frames come back.
 *   npx tsx scripts/ws-smoke-test.ts --base https://<prod>.vercel.app
 * Preview URLs need Deployment Protection bypass (add ?x-vercel-protection-bypass=... via --bypass).
 */
import { config } from "dotenv";
config({ path: ".env.local" });
import WebSocket from "ws";
import { signToken } from "../lib/security/sessionToken";

const arg = (k: string) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : undefined);
const base = (arg("--base") ?? process.env.NOVA_BASE_URL ?? "").replace(/\/$/, "");
const bypass = arg("--bypass");
const secret = process.env.SESSION_SIGNING_SECRET;

async function main() {
  if (!base || !secret) throw new Error("Need --base and SESSION_SIGNING_SECRET");
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (process.env.EVAL_TOKEN) headers["x-eval-token"] = process.env.EVAL_TOKEN;
  const r = await fetch(`${base}/api/chat`, { method: "POST", headers, body: JSON.stringify({ action: "start", scenarioId: "helpline_inbound", customerId: null }) });
  const j = await r.json();
  if (!r.ok) throw new Error(`start failed: ${j.error}`);
  const st = signToken({ sid: j.sessionId, m: "relay" }, secret, 300);
  const url = `${base.replace(/^http/, "ws")}/api/relay?st=${encodeURIComponent(st)}${bypass ? `&x-vercel-protection-bypass=${bypass}` : ""}`;
  console.log(`Connecting ${url.replace(/st=[^&]+/, "st=…")}`);

  const ws = new WebSocket(url);
  const frames: { type: string; token?: string; last?: boolean }[] = [];
  const t0 = Date.now();
  let firstAt = 0;
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout waiting for text frames")), 20000);
    ws.on("open", () => {
      ws.send(JSON.stringify({ type: "setup", sessionId: "VXsmoke", callSid: `CAsmoke${Date.now()}`, from: "client:smoke", to: "app", direction: "inbound", customParameters: {} }));
      setTimeout(() => ws.send(JSON.stringify({ type: "prompt", voicePrompt: "Hi, my cheque bounced and I want to sort it out.", lang: "en-IN", last: true })), 300);
    });
    ws.on("message", (d) => {
      const m = JSON.parse(d.toString());
      frames.push(m);
      if (m.type === "text" && !firstAt) firstAt = Date.now();
      if ((m.type === "text" && m.last) || m.type === "end") { clearTimeout(timer); resolve(); }
    });
    ws.on("error", (e) => { clearTimeout(timer); reject(e); });
    ws.on("close", (code, reason) => { if (!frames.length) { clearTimeout(timer); reject(new Error(`closed ${code} ${reason}`)); } });
  });
  ws.close();
  const text = frames.filter((f) => f.type === "text").map((f) => f.token).join("");
  console.log(`✔ ${frames.length} frames, first text after ${firstAt - t0} ms\nAGENT: ${text}`);
  if (!text.trim()) throw new Error("no text frames");
}

main().catch((e) => { console.error("✖", e.message); process.exit(1); });

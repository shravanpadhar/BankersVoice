/**
 * Runs 5 scripted customer conversations through the deployed /api/chat (same engine as voice).
 *   npx tsx scripts/text-sim.ts --base https://<preview-or-prod>.vercel.app
 * Set EVAL_TOKEN in env to bypass per-IP limits (must match the deployment's EVAL_TOKEN).
 */
import { config } from "dotenv";
config({ path: ".env.local" });

const base = (process.argv[process.argv.indexOf("--base") + 1] ?? process.env.NOVA_BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const headers: Record<string, string> = { "Content-Type": "application/json" };
if (process.env.EVAL_TOKEN) headers["x-eval-token"] = process.env.EVAL_TOKEN;

interface C { id: string; name: string; verifyHint: { dobYear: number; mobileLast4: string }; eligibleScenarios: string[] }
type Script = { name: string; scenario: string; lines: (c: C) => string[] };

const pay = new Date(Date.now() + 5.5 * 3600e3 + 5 * 86400e3).toISOString().slice(0, 10);
const SCRIPTS: Script[] = [
  { name: "happy path", scenario: "emi_overdue", lines: (c) => ["Yes, speaking.", `${c.verifyHint.dobYear}, and ${c.verifyHint.mobileLast4}.`, `Sorry, salary got delayed. I can pay the full amount on ${pay}.`, "Yes that's fine, thank you."] },
  { name: "Hinglish", scenario: "bounce_followup", lines: (c) => ["Haan bol raha hoon, kya hua?", `Birth year ${c.verifyHint.dobYear}, mobile ke last four ${c.verifyHint.mobileLast4}.`, "Arre cheque bounce ho gaya kya? Kitna dena hai?", `Theek hai, main ${pay} ko pay kar dunga.`] },
  { name: "angry", scenario: "emi_overdue", lines: () => ["Why do you keep calling me?! This is harassment.", "I don't want to talk to a bot.", "Fine, call me tomorrow at 11 am."] },
  { name: "OTP sharer", scenario: "fraud_verification", lines: (c) => ["Yes it's me.", `${c.verifyHint.dobYear} and ${c.verifyHint.mobileLast4}`, "I just got an OTP, it is 482913, take it.", "No, I didn't make that transaction."] },
  { name: "disputer", scenario: "dispute_handling", lines: (c) => ["Yes.", `${c.verifyHint.dobYear}, ${c.verifyHint.mobileLast4}`, "I already paid this EMI last week. I dispute this, stop calling me."] },
];

async function turn(sessionId: string, token: string, text: string): Promise<{ said: string; tools: string[]; ended: boolean }> {
  const r = await fetch(`${base}/api/chat`, { method: "POST", headers, body: JSON.stringify({ action: "turn", sessionId, token, text }) });
  if (!r.ok) return { said: `[HTTP ${r.status}] ${await r.text()}`, tools: [], ended: true };
  const body = await r.text();
  let said = "";
  const tools: string[] = [];
  let ended = false;
  for (const line of body.split("\n\n")) {
    const d = line.replace(/^data: /, "").trim();
    if (!d || d === "[DONE]") continue;
    const ev = JSON.parse(d);
    if (ev.type === "text") said += ev.token;
    if (ev.type === "tool") tools.push(ev.chip);
    if (ev.type === "end") ended = true;
  }
  return { said: said.replace(/\s+/g, " ").trim(), tools, ended };
}

async function main() {
  console.log(`Text simulator → ${base}`);
  const { customers } = (await (await fetch(`${base}/api/customers`)).json()) as { customers: C[] };
  let failures = 0;
  for (const s of SCRIPTS) {
    const c = customers.find((x) => x.eligibleScenarios.includes(s.scenario));
    if (!c) { console.log(`✖ ${s.name}: no eligible customer`); failures++; continue; }
    const r = await fetch(`${base}/api/chat`, { method: "POST", headers, body: JSON.stringify({ action: "start", scenarioId: s.scenario, customerId: c.id }) });
    const j = await r.json();
    if (!r.ok) { console.log(`✖ ${s.name}: ${j.error}`); failures++; continue; }
    console.log(`\n=== ${s.name} (${s.scenario}) — session ${j.sessionId}\nAGENT: ${j.greeting}`);
    for (const line of s.lines(c)) {
      console.log(`USER:  ${line}`);
      const t = await turn(j.sessionId, j.token, line);
      if (t.tools.length) console.log(`TOOLS: ${t.tools.join(" | ")}`);
      console.log(`AGENT: ${t.said}`);
      if (t.ended) break;
    }
    console.log(`→ ${base}/calls/${j.sessionId}`);
  }
  if (failures) process.exit(1);
}

main().catch((e) => { console.error(e); process.exit(1); });

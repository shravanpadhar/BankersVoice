"use client";
import { useEffect, useState } from "react";
import { SCENARIOS } from "@/lib/personas/scenarios";

interface C { id: string; name: string; product: string; eligibleScenarios: string[] }

export function DialForm() {
  const [customers, setCustomers] = useState<C[]>([]);
  const [scenarioId, setScenarioId] = useState("emi_due_reminder");
  const [pickedCustomer, setCustomerId] = useState("");
  const [to, setTo] = useState("");
  const [passcode, setPasscode] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { fetch("/api/customers").then((r) => r.json()).then((j) => setCustomers(j.customers ?? [])).catch(() => undefined); }, []);
  const eligible = customers.filter((c) => c.eligibleScenarios.includes(scenarioId));
  const customerId = eligible.find((c) => c.id === pickedCustomer) ? pickedCustomer : eligible[0]?.id ?? "";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const r = await fetch("/api/dial", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ passcode, to, scenarioId, customerId }) });
      const j = await r.json();
      setMsg(r.ok ? { ok: true, text: `Dialling… session ${j.sessionId}` } : { ok: false, text: j.error ?? "Failed" });
    } finally { setBusy(false); }
  }

  return (
    <div className="mx-auto max-w-lg px-4 py-10">
      <h1 className="text-2xl font-semibold tracking-tight">Admin: outbound PSTN call</h1>
      <p className="mt-1 text-sm text-muted">Only allowlisted numbers, only 08:00–19:00 IST. Uses Twilio credit.</p>
      <form onSubmit={submit} className="mt-6 space-y-4 rounded-2xl border border-line bg-white p-6 text-sm">
        <label className="block font-medium">Passcode<input type="password" autoComplete="current-password" value={passcode} onChange={(e) => setPasscode(e.target.value)} className="mt-1 w-full rounded-lg border border-line px-3 py-2" required /></label>
        <label className="block font-medium">Phone number (E.164)<input value={to} onChange={(e) => setTo(e.target.value)} placeholder="+9198XXXXXXXX" className="mt-1 w-full rounded-lg border border-line px-3 py-2 font-mono" required /></label>
        <label className="block font-medium">Scenario
          <select value={scenarioId} onChange={(e) => setScenarioId(e.target.value)} className="mt-1 w-full rounded-lg border border-line px-2 py-2">
            {SCENARIOS.filter((s) => s.direction === "outbound").map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
          </select>
        </label>
        <label className="block font-medium">Customer
          <select value={customerId} onChange={(e) => setCustomerId(e.target.value)} className="mt-1 w-full rounded-lg border border-line px-2 py-2">
            {eligible.map((c) => <option key={c.id} value={c.id}>{c.name} · {c.product}</option>)}
          </select>
        </label>
        <button disabled={busy || !customerId} className="w-full rounded-lg bg-navy py-2.5 font-medium text-white disabled:opacity-40">{busy ? "Dialling…" : "Dial"}</button>
        {msg && <p role="status" className={msg.ok ? "text-ok" : "text-danger"}>{msg.text}</p>}
      </form>
    </div>
  );
}

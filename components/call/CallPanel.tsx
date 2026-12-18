"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { MAIN_PERSONAS, PERSONAS } from "@/lib/personas";
import { SCENARIOS } from "@/lib/personas/scenarios";
import type { PersonaId } from "@/lib/types";
import { PersonaAvatar } from "./PersonaAvatar";
import { CallTimer } from "./CallTimer";
import { TranscriptStream, type Line } from "./TranscriptStream";
import { Turnstile } from "./Turnstile";

interface CustomerRow {
  id: string; name: string; language: string; product: string; accountMasked: string; daysPastDue: number; status: string;
  riskBand: string; collectionsPaused: boolean; verifyHint: { dobYear: number; mobileLast4: string }; eligibleScenarios: string[];
}
interface Health { voice: boolean; llm: { any: boolean }; turnstile: boolean; maxCallSeconds: number; store: string }
interface PersonaInfo { id: string; name: string; department: string; color: string }
type Status = "idle" | "connecting" | "live" | "ended";

// Minimal shape of the Twilio Voice SDK objects we use.
interface TwCall { on(e: string, cb: (...a: never[]) => void): void; mute(m: boolean): void; disconnect(): void }
interface TwDevice { connect(o: { params: Record<string, string> }): Promise<TwCall>; destroy(): void }

const TURNSTILE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
const personaInfo = (id: string): PersonaInfo => {
  const p = PERSONAS[id as PersonaId];
  return { id: p.id, name: p.name, department: p.department, color: p.color };
};

export function CallPanel() {
  const sp = useSearchParams();
  const [health, setHealth] = useState<Health | null>(null);
  const [customers, setCustomers] = useState<CustomerRow[] | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [mode, setMode] = useState<"voice" | "text">(sp.get("mode") === "text" ? "text" : "voice");
  const [scenarioId, setScenarioId] = useState<string>(sp.get("scenario") ?? "emi_overdue");
  const [pickedCustomer, setCustomerId] = useState<string>("");
  const [status, setStatus] = useState<Status>("idle");
  const [livePersona, setPersona] = useState<PersonaInfo | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [speaking, setSpeaking] = useState(false);
  const [muted, setMuted] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [banner, setBanner] = useState<string | null>(null);
  const [micModal, setMicModal] = useState(false);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const session = useRef<{ id: string; token: string } | null>(null);
  const call = useRef<TwCall | null>(null);
  const device = useRef<TwDevice | null>(null);
  const startedAt = useRef<number>(0);
  const maxSeconds = health?.maxCallSeconds ?? 270;

  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    Promise.all([fetch("/api/health").then((r) => r.json()), fetch("/api/customers").then((r) => r.json())])
      .then(([h, c]) => {
        setHealth(h);
        setCustomers(c.customers ?? []);
        setLoadErr(null);
        if (!h.voice) setMode("text");
      })
      .catch(() => setLoadErr("Couldn't load the demo data."));
  }, [nonce]);
  const load = () => setNonce((n) => n + 1);

  const scenario = SCENARIOS.find((s) => s.id === scenarioId) ?? SCENARIOS[0];
  const eligible = useMemo(() => (customers ?? []).filter((c) => c.eligibleScenarios.includes(scenario.id)), [customers, scenario.id]);
  const customerId = scenario.direction === "inbound" ? "" : eligible.find((c) => c.id === pickedCustomer) ? pickedCustomer : eligible[0]?.id ?? "";
  const persona: PersonaInfo = status === "idle" || !livePersona ? personaInfo(scenario.personaId) : livePersona;
  const selected = eligible.find((c) => c.id === customerId);

  // call timer
  useEffect(() => {
    if (status !== "live") return;
    const t = setInterval(() => {
      const s = (Date.now() - startedAt.current) / 1000;
      setElapsed(s);
      if (mode === "voice" && s > maxSeconds + 5) call.current?.disconnect();
    }, 500);
    return () => clearInterval(t);
  }, [status, mode, maxSeconds]);

  // voice transcript polling
  useEffect(() => {
    if (mode !== "voice" || !sessionId || (status !== "live" && status !== "ended")) return;
    let stop = false;
    const tick = async () => {
      const r = await fetch(`/api/calls/${sessionId}`).then((x) => x.json()).catch(() => null);
      if (!r?.turns || stop) return;
      const out: Line[] = [];
      for (const t of r.turns as { role: string; text: string; personaId: string; toolResult?: { error?: string }; interrupted?: boolean }[]) {
        if (t.role === "user") out.push({ kind: "user", text: t.text });
        else if (t.role === "assistant" && t.text) { const p = personaInfo(t.personaId ?? "greeter"); out.push({ kind: "agent", text: t.text, name: p.name, color: p.color, interrupted: t.interrupted }); }
        else if (t.role === "tool") out.push({ kind: "tool", text: t.text, ok: !t.toolResult?.error });
        else if (t.role === "system") out.push({ kind: "system", text: t.text });
      }
      setLines(out);
      const last = r.session?.personaId;
      if (last) setPersona(personaInfo(last));
    };
    void tick();
    const iv = setInterval(tick, 2000);
    return () => { stop = true; clearInterval(iv); };
  }, [mode, status, sessionId]);

  const reset = () => { session.current = null; setSessionId(null); setPersona(null); setLines([]); setElapsed(0); setBanner(null); setStatus("idle"); setMuted(false); };

  // ---------------- text mode ----------------
  async function startText() {
    setBanner(null);
    setStatus("connecting");
    const r = await fetch("/api/chat", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "start", scenarioId, customerId: scenario.direction === "inbound" ? null : customerId, turnstileToken }),
    });
    const j = await r.json();
    if (!r.ok) { setStatus("idle"); setBanner(j.error ?? "Couldn't start."); return; }
    session.current = { id: j.sessionId, token: j.token };
    setSessionId(j.sessionId);
    setPersona(j.persona);
    setLines([{ kind: "agent", text: j.greeting, name: j.persona.name, color: j.persona.color }]);
    startedAt.current = Date.now();
    setStatus("live");
  }

  async function sendText(e?: React.FormEvent) {
    e?.preventDefault();
    const text = input.trim();
    if (!text || !session.current || busy) return;
    setInput("");
    setBusy(true);
    setSpeaking(true);
    let cur = persona;
    setLines((l) => [...l, { kind: "user", text }, { kind: "agent", text: "", name: cur.name, color: cur.color }]);
    const appendAgent = (tok: string) => setLines((l) => {
      const copy = [...l];
      for (let i = copy.length - 1; i >= 0; i--) {
        const x = copy[i];
        if (x.kind === "agent") { copy[i] = { ...x, text: (x.text + tok).replace(/\s+/g, " ") }; return copy; }
        if (x.kind === "user") break;
      }
      return [...copy, { kind: "agent", text: tok.trim(), name: cur.name, color: cur.color }];
    });
    try {
      const r = await fetch("/api/chat", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "turn", sessionId: session.current.id, token: session.current.token, text }),
      });
      if (!r.ok || !r.body) {
        const j = await r.json().catch(() => ({}));
        setLines((l) => [...l.filter((x) => !(x.kind === "agent" && !x.text)), { kind: "system", text: j.error ?? "Request failed" }]);
        if (j.code === "ended") setStatus("ended");
        return;
      }
      const reader = r.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const parts = buf.split("\n\n");
        buf = parts.pop() ?? "";
        for (const part of parts) {
          const data = part.replace(/^data: /, "").trim();
          if (!data || data === "[DONE]") continue;
          const ev = JSON.parse(data);
          if (ev.type === "text" && ev.token) appendAgent(ev.token);
          else if (ev.type === "tool") setLines((l) => [...l, { kind: "tool", text: ev.chip, ok: ev.ok }]);
          else if (ev.type === "system") setLines((l) => [...l, { kind: "system", text: ev.message }]);
          else if (ev.type === "language") setLines((l) => [...l, { kind: "system", text: `Language switched to ${ev.lang === "hi-IN" ? "Hindi" : "Hinglish"}` }]);
          else if (ev.type === "handoff") {
            cur = ev.persona;
            setPersona(ev.persona);
            setLines((l) => [...l, { kind: "agent", text: "", name: ev.persona.name, color: ev.persona.color }]);
          } else if (ev.type === "persona") setPersona(ev.persona);
          else if (ev.type === "end") setStatus("ended");
        }
      }
      setLines((l) => l.filter((x) => !(x.kind === "agent" && !x.text)));
    } finally {
      setBusy(false);
      setSpeaking(false);
    }
  }

  async function endText() {
    if (session.current) {
      await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "end", sessionId: session.current.id, token: session.current.token }) }).catch(() => undefined);
    }
    setStatus("ended");
  }

  // ---------------- voice mode ----------------
  async function startVoice() {
    setBanner(null);
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true });
      s.getTracks().forEach((t) => t.stop());
    } catch {
      setMicModal(true);
      return;
    }
    setStatus("connecting");
    const r = await fetch("/api/token", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scenarioId, customerId: scenario.direction === "inbound" ? null : customerId, turnstileToken }),
    });
    const j = await r.json();
    if (!r.ok) {
      setStatus("idle");
      setBanner(j.error ?? "Couldn't start the call.");
      if (j.code === "limit" || j.code === "voice_disabled") setMode("text");
      return;
    }
    session.current = { id: j.sessionId, token: j.sessionToken };
    setSessionId(j.sessionId);
    setPersona(j.persona);
    try {
      const { Device } = await import("@twilio/voice-sdk");
      const d = new Device(j.token, { logLevel: 1, codecPreferences: ["opus", "pcmu"] as never }) as unknown as TwDevice;
      device.current = d;
      const c = await d.connect({ params: { sessionToken: j.sessionToken } });
      call.current = c;
      c.on("accept", () => { startedAt.current = Date.now(); setStatus("live"); });
      c.on("volume", ((_in: number, out: number) => setSpeaking(out > 0.02)) as never);
      c.on("disconnect", () => { setStatus("ended"); setSpeaking(false); d.destroy(); });
      c.on("error", ((err: { message?: string }) => setBanner(`Call error: ${err?.message ?? "unknown"}`)) as never);
    } catch (e) {
      setStatus("idle");
      setBanner(`Couldn't connect: ${(e as Error).message}`);
    }
  }
  const hangUp = () => (mode === "voice" ? call.current?.disconnect() : endText());
  const toggleMute = () => { const m = !muted; call.current?.mute(m); setMuted(m); };

  const start = () => (mode === "voice" ? startVoice() : startText());
  const canStart = !!health?.llm.any && (scenario.direction === "inbound" || !!customerId) && (!TURNSTILE_KEY || !!turnstileToken);
  const inCall = status === "live" || status === "connecting";

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 grid gap-5 lg:grid-cols-[320px_1fr_380px]">
      {/* Left: pickers */}
      <section aria-label="Call setup" className="rounded-2xl border border-line bg-white p-4 space-y-4">
        <div role="radiogroup" aria-label="Mode" className="grid grid-cols-2 rounded-lg bg-slate-100 p-1 text-sm">
          {(["voice", "text"] as const).map((m) => (
            <button key={m} role="radio" aria-checked={mode === m} disabled={inCall || (m === "voice" && health !== null && !health.voice)}
              onClick={() => setMode(m)}
              className={`rounded-md py-1.5 font-medium disabled:opacity-50 ${mode === m ? "bg-white shadow-sm" : "text-muted"}`}>
              {m === "voice" ? "🎙 Voice" : "⌨ Text"}
            </button>
          ))}
        </div>
        {health && !health.voice && <p className="text-xs text-muted">Voice is offline (promo credit unset or expired). Text Mode uses the same agent engine.</p>}

        <label className="block text-sm font-medium">Scenario
          <select value={scenarioId} disabled={inCall} onChange={(e) => setScenarioId(e.target.value)}
            className="mt-1 w-full rounded-lg border border-line bg-white px-2 py-2 text-sm">
            <optgroup label={PERSONAS.greeter.name}>
              {SCENARIOS.filter((s) => s.personaId === "greeter").map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
            </optgroup>
            {MAIN_PERSONAS.map((p) => (
              <optgroup key={p.id} label={`${p.name} — ${p.department}`}>
                {SCENARIOS.filter((s) => s.personaId === p.id).map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
        <p className="text-xs text-muted">{scenario.goal}</p>

        {scenario.direction === "outbound" ? (
          <label className="block text-sm font-medium">Synthetic customer
            {customers === null ? <div className="mt-1 h-9 rounded-lg bg-slate-100 animate-pulse" /> : (
              <select value={customerId} disabled={inCall} onChange={(e) => setCustomerId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-line bg-white px-2 py-2 text-sm">
                {eligible.length === 0 && <option value="">No eligible customers</option>}
                {eligible.map((c) => (
                  <option key={c.id} value={c.id}>{c.name} · {c.product} {c.accountMasked}{c.daysPastDue ? ` · ${c.daysPastDue} DPD` : ""}{c.collectionsPaused ? " · paused" : ""}</option>
                ))}
              </select>
            )}
          </label>
        ) : <p className="text-sm text-muted">Inbound helpline: say what you need and the greeter will connect the right persona.</p>}

        {selected && (
          <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 text-xs text-amber-950">
            <p className="font-medium">Identity check answers (synthetic)</p>
            <p className="mt-1">Birth year <b className="font-mono">{selected.verifyHint.dobYear}</b> · mobile ending <b className="font-mono">{selected.verifyHint.mobileLast4}</b></p>
            <p className="mt-1 text-amber-900/80">Language: {selected.language} · risk: {selected.riskBand}</p>
          </div>
        )}
        <Turnstile siteKey={TURNSTILE_KEY} onToken={setTurnstileToken} />
        {loadErr && <p role="alert" className="text-sm text-danger">{loadErr} <button className="underline" onClick={load}>Retry</button></p>}
      </section>

      {/* Center: call panel */}
      <section aria-label="Call" className="rounded-2xl border border-line bg-white p-6 flex flex-col items-center text-center">
        <PersonaAvatar name={persona.name} color={persona.color} speaking={speaking && inCall} size={120} />
        <h1 className="mt-5 text-xl font-semibold">{persona.name}</h1>
        <p className="text-sm" style={{ color: persona.color }}>{persona.department}</p>
        <p className="mt-1 text-xs text-muted">AI assistant · Nova Demo Bank</p>
        <div className="mt-4 h-6">
          {status === "connecting" && <span className="text-sm text-muted">Connecting to {persona.name}…</span>}
          {status === "live" && <CallTimer seconds={elapsed} max={maxSeconds} />}
          {status === "ended" && <span className="text-sm text-muted">Call ended</span>}
        </div>

        {banner && <div role="alert" className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">{banner}</div>}
        {health && !health.llm.any && <div role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900">No LLM key is configured on the server yet.</div>}

        <div className="mt-6 flex items-center gap-3">
          {status === "idle" && (
            <button onClick={start} disabled={!canStart}
              className="min-h-14 rounded-full bg-ok px-8 text-white text-lg font-semibold shadow disabled:opacity-40">
              {mode === "voice" ? "📞 Call" : "💬 Start chat"}
            </button>
          )}
          {inCall && (
            <>
              {mode === "voice" && (
                <button onClick={toggleMute} aria-pressed={muted} className="min-h-14 rounded-full border border-line px-5 font-medium">
                  {muted ? "🔇 Unmute" : "🎙 Mute"}
                </button>
              )}
              <button onClick={hangUp} className="min-h-14 rounded-full bg-danger px-8 text-white font-semibold">Hang up</button>
            </>
          )}
          {status === "ended" && (
            <>
              <button onClick={reset} className="min-h-14 rounded-full bg-navy px-6 text-white font-medium">New call</button>
              {sessionId && <Link href={`/calls/${sessionId}`} className="min-h-14 inline-flex items-center rounded-full border border-line px-6 font-medium">View analysis →</Link>}
            </>
          )}
        </div>

        {mode === "text" && status === "live" && (
          <form onSubmit={sendText} className="mt-8 w-full max-w-xl flex gap-2">
            <label htmlFor="msg" className="sr-only">Your reply</label>
            <input id="msg" value={input} onChange={(e) => setInput(e.target.value)} autoFocus disabled={busy}
              placeholder='Try: "haan main Rohan bol raha hoon" or "my OTP is 123456"'
              className="flex-1 rounded-xl border border-line px-3 py-3 text-sm" maxLength={1000} />
            <button disabled={busy || !input.trim()} className="rounded-xl bg-navy px-4 text-white text-sm font-medium disabled:opacity-40">Send</button>
          </form>
        )}
        <p className="mt-auto pt-8 text-xs text-muted max-w-md">
          Calls are capped at {Math.floor(maxSeconds / 60)}:{String(maxSeconds % 60).padStart(2, "0")}. The agent will never ask for an OTP, PIN, CVV or password — try to share one and watch it stop you.
        </p>
      </section>

      {/* Right: transcript */}
      <section aria-label="Transcript" className="rounded-2xl border border-line bg-white p-4 lg:max-h-[calc(100vh-7rem)] overflow-y-auto">
        <h2 className="text-sm font-semibold mb-3">Live transcript</h2>
        <TranscriptStream lines={lines} emptyHint="Transcript and tool actions appear here. They double as captions." />
      </section>

      {/* Mobile sticky hang-up */}
      {inCall && (
        <div className="lg:hidden fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white p-3 flex gap-3">
          {mode === "voice" && <button onClick={toggleMute} aria-pressed={muted} className="flex-1 min-h-14 rounded-xl border border-line font-medium">{muted ? "Unmute" : "Mute"}</button>}
          <button onClick={hangUp} className="flex-1 min-h-14 rounded-xl bg-danger text-white font-semibold">Hang up</button>
        </div>
      )}

      {micModal && (
        <div role="dialog" aria-modal="true" aria-labelledby="mic-title" className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="max-w-md rounded-2xl bg-white p-6">
            <h2 id="mic-title" className="text-lg font-semibold">Microphone access needed</h2>
            <p className="mt-2 text-sm text-muted">Your browser blocked the microphone. Click the lock icon in the address bar, allow Microphone for this site, then try again. Voice calls need HTTPS.</p>
            <div className="mt-5 flex gap-3 justify-end">
              <button onClick={() => setMicModal(false)} className="rounded-lg border border-line px-4 py-2 text-sm">Close</button>
              <button onClick={() => { setMicModal(false); setMode("text"); }} className="rounded-lg bg-navy px-4 py-2 text-sm text-white">Use Text Mode instead</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

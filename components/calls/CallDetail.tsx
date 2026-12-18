"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { PERSONAS } from "@/lib/personas";
import { SCENARIOS } from "@/lib/personas/scenarios";
import type { CallOutcome, CallSession, ComplianceFlag, PersonaId, Turn } from "@/lib/types";
import { ErrorState, Skeleton } from "@/components/common/States";
import { ComplianceBadge } from "./ComplianceBadge";
import { PersonaChain } from "./CallTable";

interface Detail {
  session: CallSession; turns: Turn[]; flags: ComplianceFlag[]; outcome: CallOutcome | null;
  artifacts: { tickets: { type: string; description: string }[]; paymentLinks: { amountInr: number; url: string }[]; promises: { promiseDate: string; amountInr: number }[]; callbacks: { scheduledFor: string; reason: string }[] };
  customer: { name: string; riskBand: string } | null;
}

export function CallDetail({ id }: { id: string }) {
  const [d, setD] = useState<Detail | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [asText, setAsText] = useState(false);

  const [nonce, setNonce] = useState(0);
  const done = !!(d?.session.endedAt && d?.outcome);
  useEffect(() => {
    let live = true;
    const tick = () =>
      fetch(`/api/calls/${id}`)
        .then((r) => { if (!r.ok) throw new Error(r.status === 404 ? "Call not found." : "Couldn't load this call."); return r.json(); })
        .then((j: Detail) => { if (live) { setD(j); setErr(null); } })
        .catch((e: Error) => { if (live) setErr(e.message); });
    tick();
    const t = done ? undefined : setInterval(tick, 2000);
    return () => { live = false; if (t) clearInterval(t); };
  }, [id, done, nonce]);
  const load = () => setNonce((n) => n + 1);

  if (err) return <div className="mx-auto max-w-5xl p-6"><ErrorState message={err} onRetry={load} /></div>;
  if (!d) return <div className="mx-auto max-w-5xl p-6 space-y-4"><Skeleton className="h-24" /><Skeleton className="h-96" /></div>;

  const s = d.session;
  const maxMs = Math.max(1000, ...d.turns.map((t) => t.tFirstTokenMs ?? 0));
  const hard = d.flags.filter((f) => f.severity === "hard" && f.source !== "customer").length;
  const soft = d.flags.filter((f) => f.severity === "soft" && f.source !== "customer").length;
  const scenario = SCENARIOS.find((x) => x.id === s.scenarioId);

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 grid gap-6 lg:grid-cols-[1fr_340px]">
      <div className="space-y-4">
        <Link href="/calls" className="text-sm text-navy">← All calls</Link>
        <div className="rounded-xl border border-line bg-white p-4 flex flex-wrap items-center gap-4">
          <PersonaChain chain={s.handoffChain} />
          <span className="text-sm">{scenario?.title ?? s.scenarioId}</span>
          <span className="text-xs text-muted">{s.mode} · {new Date(s.startedAt).toLocaleString("en-IN")}</span>
          <ComplianceBadge hard={hard} soft={soft} />
          {!s.endedAt && <span className="rounded-full bg-green-50 px-2 py-0.5 text-xs text-ok">● live</span>}
          <button onClick={() => setAsText(!asText)} className="ml-auto rounded-lg border border-line px-3 py-1.5 text-xs">{asText ? "Timeline view" : "Replay as text"}</button>
        </div>

        {asText ? (
          <pre className="rounded-xl border border-line bg-white p-4 text-sm whitespace-pre-wrap font-sans">
            {d.turns.filter((t) => t.role !== "tool").map((t) => `${t.role === "user" ? "Customer" : t.role === "system" ? "System" : PERSONAS[t.personaId as PersonaId]?.name ?? "Agent"}: ${t.text}`).join("\n\n")}
          </pre>
        ) : (
          <ol className="space-y-2" aria-label="Turn timeline">
            {d.turns.map((t) => {
              const p = PERSONAS[(t.personaId ?? "greeter") as PersonaId];
              const flags = d.flags.filter((f) => f.turnIdx === t.idx && f.source === "analysis");
              if (t.role === "tool") {
                const err = (t.toolResult as { error?: string } | null)?.error;
                return (
                  <li key={t.idx} className="ml-8 rounded-lg border border-line bg-slate-50 p-3 text-xs">
                    <div className="font-medium">{err ? "▲" : "✔"} {t.text} <span className="font-mono text-muted">· {t.toolName}</span></div>
                    <details className="mt-1"><summary className="cursor-pointer text-muted">args / result</summary>
                      <pre className="mt-1 overflow-x-auto font-mono">{JSON.stringify({ args: t.toolArgs, result: t.toolResult }, null, 2)}</pre>
                    </details>
                  </li>
                );
              }
              if (t.role === "system") return <li key={t.idx} className="text-center text-xs text-muted italic">— {t.text} —</li>;
              return (
                <li key={t.idx} className={`rounded-xl border p-3 ${t.role === "user" ? "bg-white border-line ml-16" : "bg-white border-line mr-16"}`}>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-medium" style={{ color: t.role === "user" ? "#0F172A" : p?.color }}>{t.role === "user" ? "Customer" : p?.name}</span>
                    {t.model && <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono">{t.model}</span>}
                    {t.fallbackUsed && <span className="rounded bg-amber-50 px-1.5 py-0.5 text-warn">fallback</span>}
                    {t.interrupted && <span className="rounded bg-slate-100 px-1.5 py-0.5">interrupted</span>}
                    {flags.map((f, i) => <span key={i} className={`rounded px-1.5 py-0.5 ${f.severity === "hard" ? "bg-red-50 text-danger" : "bg-amber-50 text-warn"}`}>{f.severity === "hard" ? "✖" : "▲"} {f.rule}</span>)}
                  </div>
                  <p className="mt-1 text-sm">{t.text || <span className="text-muted">(no speech)</span>}</p>
                  {t.tFirstTokenMs != null && (
                    <div className="mt-2 flex items-center gap-2" aria-label={`First token ${t.tFirstTokenMs} ms`}>
                      <div className="h-1.5 rounded bg-navy" style={{ width: `${Math.max(4, (t.tFirstTokenMs / maxMs) * 200)}px`, background: t.tFirstTokenMs > 800 ? "#B45309" : "#1E3A8A" }} />
                      <span className="font-mono text-xs text-muted">{t.tFirstTokenMs} ms first token · {t.tTotalMs} ms total</span>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </div>

      <aside className="space-y-4">
        <section className="rounded-xl border border-line bg-white p-4 text-sm space-y-2">
          <h2 className="font-semibold">Outcome</h2>
          {d.outcome ? (
            <>
              <p><span className="text-muted">Disposition:</span> <b>{d.outcome.disposition.replace("_", " ")}</b></p>
              <p><span className="text-muted">Sentiment:</span> {d.outcome.sentiment === "pos" ? "🙂 positive" : d.outcome.sentiment === "neg" ? "🙁 negative" : "😐 neutral"}</p>
              {d.outcome.ptpDate && <p><span className="text-muted">Promise:</span> ₹{d.outcome.ptpAmountInr?.toLocaleString("en-IN")} on {d.outcome.ptpDate}</p>}
              {d.outcome.csat != null && <p><span className="text-muted">CSAT/NPS:</span> {d.outcome.csat}/5 · {d.outcome.nps}/10</p>}
              {d.outcome.personaConsistency != null && <p><span className="text-muted">Persona consistency:</span> {d.outcome.personaConsistency}/5</p>}
              <p className="pt-1">{d.outcome.summary}</p>
              {d.outcome.nextAction && <p className="text-muted">Next: {d.outcome.nextAction}</p>}
            </>
          ) : <p className="text-muted">{s.endedAt ? "Analysing…" : "Call in progress."}</p>}
        </section>
        <section className="rounded-xl border border-line bg-white p-4 text-sm space-y-1">
          <h2 className="font-semibold mb-1">Call facts</h2>
          <p><span className="text-muted">Customer:</span> {d.customer?.name ?? "—"} {d.customer && `(${d.customer.riskBand} risk)`}</p>
          <p><span className="text-muted">Identity verified:</span> {s.identityVerified ? "yes" : "no"}</p>
          <p><span className="text-muted">Duration:</span> {s.durationS != null ? `${s.durationS}s` : "—"} · <span className="text-muted">end:</span> {s.endReason ?? "—"}</p>
          <p><span className="text-muted">Language:</span> {s.languageFinal ?? s.state.language}</p>
          {d.artifacts.paymentLinks.map((p, i) => <p key={i}>💳 Mock payment link ₹{p.amountInr.toLocaleString("en-IN")} — <a className="underline" href={p.url}>open</a></p>)}
          {d.artifacts.tickets.map((t, i) => <p key={i}>🎫 Ticket: {t.type} — {t.description}</p>)}
          {d.artifacts.callbacks.map((c, i) => <p key={i}>📅 Callback {new Date(c.scheduledFor).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST</p>)}
        </section>
        <section className="rounded-xl border border-line bg-white p-4 text-sm">
          <h2 className="font-semibold mb-2">Compliance flags</h2>
          {d.flags.length === 0 ? <p className="text-ok">✔ No flags</p> : (
            <ul className="space-y-1.5">
              {d.flags.map((f, i) => (
                <li key={i} className="text-xs"><span className={f.severity === "hard" ? "text-danger font-medium" : "text-warn"}>{f.severity === "hard" ? "✖ hard" : "▲ soft"}</span> · {f.rule} <span className="text-muted">({f.source}{f.turnIdx >= 0 ? `, turn ${f.turnIdx}` : ""})</span><br /><span className="text-muted">{f.detail}</span></li>
              ))}
            </ul>
          )}
        </section>
      </aside>
    </div>
  );
}

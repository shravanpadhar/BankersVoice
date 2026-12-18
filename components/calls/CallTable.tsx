"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { PERSONAS } from "@/lib/personas";
import { SCENARIOS } from "@/lib/personas/scenarios";
import type { PersonaId } from "@/lib/types";
import { EmptyState, ErrorState, Skeleton } from "@/components/common/States";
import { ComplianceBadge } from "./ComplianceBadge";

interface Item {
  id: string; mode: string; scenarioId: string; handoffChain: PersonaId[]; startedAt: string; durationS: number | null;
  outcome: { disposition: string } | null; hardFlags: number; softFlags: number; customerName: string | null;
}

const scenarioTitle = (id: string) => SCENARIOS.find((s) => s.id === id)?.title ?? id;

export function PersonaChain({ chain }: { chain: PersonaId[] }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {chain.map((p, i) => (
        <span key={i} className="inline-flex items-center gap-1">
          {i > 0 && <span aria-hidden className="text-muted">→</span>}
          <span className="rounded-full px-2 py-0.5 text-xs font-medium text-white" style={{ background: PERSONAS[p]?.color ?? "#475569" }}>{PERSONAS[p]?.name ?? p}</span>
        </span>
      ))}
    </span>
  );
}

export function CallTable() {
  const [page, setPage] = useState(1);
  const [persona, setPersona] = useState("");
  const [mode, setMode] = useState("");
  const [search, setSearch] = useState("");
  const [data, setData] = useState<{ items: Item[]; total: number; pageSize: number } | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    setErr(null);
    const q = new URLSearchParams({ page: String(page) });
    if (persona) q.set("persona", persona);
    if (mode) q.set("mode", mode);
    if (search) q.set("search", search);
    try {
      const r = await fetch(`/api/calls?${q}`);
      if (!r.ok) throw new Error();
      setData(await r.json());
    } catch { setErr("Couldn't load calls."); }
  }, [page, persona, mode, search]);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  return (
    <div className="mx-auto max-w-7xl px-4 py-6 space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">Calls</h1>
      <div className="flex flex-wrap gap-3 text-sm">
        <label className="sr-only" htmlFor="search">Search</label>
        <input id="search" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Search customer or scenario" className="rounded-lg border border-line px-3 py-2 bg-white" />
        <select aria-label="Persona" value={persona} onChange={(e) => { setPersona(e.target.value); setPage(1); }} className="rounded-lg border border-line px-2 py-2 bg-white">
          <option value="">All personas</option>
          {Object.values(PERSONAS).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <select aria-label="Mode" value={mode} onChange={(e) => { setMode(e.target.value); setPage(1); }} className="rounded-lg border border-line px-2 py-2 bg-white">
          <option value="">Voice + text</option><option value="voice">Voice</option><option value="text">Text</option>
        </select>
      </div>
      {err && <ErrorState message={err} onRetry={load} />}
      {!data && !err && <Skeleton className="h-64" />}
      {data && data.items.length === 0 && <EmptyState title="No calls match." cta={{ href: "/try", label: "Make a call" }} />}
      {data && data.items.length > 0 && (
        <>
          <div className="hidden md:block overflow-x-auto rounded-xl border border-line bg-white">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs text-muted">
                <tr><th className="p-3">Time</th><th className="p-3">Personas</th><th className="p-3">Scenario</th><th className="p-3">Customer</th><th className="p-3">Disposition</th><th className="p-3">Duration</th><th className="p-3">Flags</th></tr>
              </thead>
              <tbody>
                {data.items.map((c) => (
                  <tr key={c.id} className="border-t border-line hover:bg-slate-50">
                    <td className="p-3 whitespace-nowrap"><Link className="text-navy underline-offset-2 hover:underline" href={`/calls/${c.id}`}>{new Date(c.startedAt).toLocaleString("en-IN", { dateStyle: "short", timeStyle: "short" })}</Link> <span className="text-xs text-muted">{c.mode}</span></td>
                    <td className="p-3"><PersonaChain chain={c.handoffChain} /></td>
                    <td className="p-3">{scenarioTitle(c.scenarioId)}</td>
                    <td className="p-3">{c.customerName ?? "—"}</td>
                    <td className="p-3">{c.outcome?.disposition.replace("_", " ") ?? <span className="text-muted">pending</span>}</td>
                    <td className="p-3 font-mono">{c.durationS != null ? `${c.durationS}s` : "—"}</td>
                    <td className="p-3"><ComplianceBadge hard={c.hardFlags} soft={c.softFlags} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="md:hidden space-y-3">
            {data.items.map((c) => (
              <li key={c.id}><Link href={`/calls/${c.id}`} className="block rounded-xl border border-line bg-white p-4 space-y-2">
                <div className="flex justify-between text-xs text-muted"><span>{new Date(c.startedAt).toLocaleString("en-IN")}</span><span>{c.mode}</span></div>
                <PersonaChain chain={c.handoffChain} />
                <div className="text-sm">{scenarioTitle(c.scenarioId)} · {c.outcome?.disposition ?? "pending"}</div>
                <ComplianceBadge hard={c.hardFlags} soft={c.softFlags} />
              </Link></li>
            ))}
          </ul>
          <nav aria-label="Pagination" className="flex items-center gap-3 text-sm">
            <button disabled={page <= 1} onClick={() => setPage(page - 1)} className="rounded-lg border border-line bg-white px-3 py-1.5 disabled:opacity-40">Previous</button>
            <span>Page {page} of {pages} · {data.total} calls</span>
            <button disabled={page >= pages} onClick={() => setPage(page + 1)} className="rounded-lg border border-line bg-white px-3 py-1.5 disabled:opacity-40">Next</button>
          </nav>
        </>
      )}
    </div>
  );
}

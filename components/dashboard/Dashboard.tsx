"use client";
import { useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Metrics } from "@/lib/analytics/metrics";
import { EmptyState, ErrorState, Skeleton } from "@/components/common/States";
import { KpiCard } from "./KpiCard";

const DISP_COLORS: Record<string, string> = {
  ptp: "#15803D", paid: "#166534", callback: "#2563EB", dispute: "#B91C1C", refused: "#9F1239", survey_done: "#7C3AED",
  closure_confirmed: "#1E40AF", no_contact: "#64748B", system_unavailable: "#B45309", other: "#94A3B8",
};
const SENT_COLORS = ["#15803D", "#64748B", "#B91C1C"];
const fmt = (v: number | null | undefined, s = "") => (v == null ? "—" : `${v}${s}`);

export function Dashboard() {
  const [range, setRange] = useState("7d");
  const [loaded, setLoaded] = useState<{ range: string; data: Metrics | null; err: string | null } | null>(null);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let live = true;
    fetch(`/api/metrics?range=${range}`)
      .then((r) => { if (!r.ok) throw new Error(); return r.json(); })
      .then((j: Metrics) => { if (live) setLoaded({ range, data: j, err: null }); })
      .catch(() => { if (live) setLoaded({ range, data: null, err: "Couldn't load metrics." }); });
    return () => { live = false; };
  }, [range, nonce]);
  const current = loaded?.range === range ? loaded : null;
  const data = current?.data ?? null;
  const err = current?.err ?? null;
  const load = () => setNonce((n) => n + 1);

  const k = data?.kpis;
  const dispKeys = data ? Object.keys(DISP_COLORS).filter((d) => data.outcomesByPersona.some((r) => (r[d] as number) > 0)) : [];

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 space-y-6">
      <div className="flex flex-wrap items-end gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Call analytics</h1>
          <p className="text-sm text-muted">Every number is computed from calls stored in the database.</p>
        </div>
        <label className="ml-auto text-sm">Range{" "}
          <select value={range} onChange={(e) => setRange(e.target.value)} className="ml-1 rounded-lg border border-line bg-white px-2 py-1.5">
            <option value="1d">24 hours</option><option value="7d">7 days</option><option value="30d">30 days</option><option value="all">All time</option>
          </select>
        </label>
      </div>

      {err && <ErrorState message={err} onRetry={load} />}
      {!data && !err && <div className="grid grid-cols-2 md:grid-cols-4 gap-4">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-24" />)}</div>}
      {data && k && k.calls === 0 && <EmptyState title="No calls yet." body="Try a call or run the text simulator (npm run sim:text)." cta={{ href: "/try", label: "Try a call" }} />}

      {data && k && k.calls > 0 && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <KpiCard label="Calls" value={String(k.calls)} hint={`${k.voiceCalls} voice · ${k.textSessions} text`} />
            <KpiCard label="Right-party contact" value={fmt(k.rightPartyContactPct, "%")} hint="Identity verified" />
            <KpiCard label="Promise-to-pay rate" value={fmt(k.promiseToPayPct, "%")} hint="Of calls with collections" tone="ok" />
            <KpiCard label="Avg handle time" value={k.avgHandleTimeS == null ? "—" : `${Math.round(k.avgHandleTimeS)} s`} />
            <KpiCard label="CSAT / NPS" value={`${fmt(k.csatAvg)} / ${fmt(k.npsAvg)}`} hint="From survey tool" />
            <KpiCard label="Hard violations" value={String(k.hardFlags)} hint={`${k.softFlags} soft flags`} tone={k.hardFlags ? "danger" : "ok"} />
            <KpiCard label="First token p50 / p95" value={`${fmt(k.firstTokenP50Ms)} / ${fmt(k.firstTokenP95Ms)}`} hint="ms, server-side" />
            <KpiCard label="LLM fallback rate" value={fmt(k.fallbackPct, "%")} hint={k.personaConsistencyAvg ? `Persona consistency ${k.personaConsistencyAvg}/5` : undefined} tone={k.fallbackPct && k.fallbackPct > 10 ? "warn" : undefined} />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <ChartCard title="Outcomes by final persona">
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={data.outcomesByPersona}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="persona" fontSize={12} /><YAxis allowDecimals={false} fontSize={12} /><Tooltip /><Legend wrapperStyle={{ fontSize: 12 }} />
                  {dispKeys.map((d) => <Bar key={d} dataKey={d} stackId="a" fill={DISP_COLORS[d]} name={d.replace("_", " ")} />)}
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
            <ChartCard title="First-token latency by day (ms)">
              <ResponsiveContainer width="100%" height={260}>
                <LineChart data={data.latencyByDay}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="day" fontSize={12} /><YAxis fontSize={12} /><Tooltip /><Legend wrapperStyle={{ fontSize: 12 }} />
                  <Line type="monotone" dataKey="p50" stroke="#1E3A8A" strokeWidth={2} dot />
                  <Line type="monotone" dataKey="p95" stroke="#B45309" strokeWidth={2} dot strokeDasharray="4 3" />
                </LineChart>
              </ResponsiveContainer>
            </ChartCard>
            <ChartCard title="Customer sentiment">
              <ResponsiveContainer width="100%" height={240}>
                <PieChart>
                  <Pie data={data.sentiment} dataKey="value" nameKey="name" innerRadius={55} outerRadius={90} label>
                    {data.sentiment.map((_, i) => <Cell key={i} fill={SENT_COLORS[i]} />)}
                  </Pie>
                  <Tooltip /><Legend wrapperStyle={{ fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            </ChartCard>
            <ChartCard title="Disposition funnel">
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={data.funnel} layout="vertical" margin={{ left: 40 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis type="number" allowDecimals={false} fontSize={12} /><YAxis type="category" dataKey="stage" width={150} fontSize={12} /><Tooltip />
                  <Bar dataKey="value" fill="#1E3A8A" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>
        </>
      )}
    </div>
  );
}

function ChartCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-line bg-white p-4 overflow-x-auto">
      <h2 className="text-sm font-semibold mb-3">{title}</h2>
      <div className="min-w-[420px]">{children}</div>
    </section>
  );
}

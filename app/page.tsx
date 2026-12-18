import Link from "next/link";
import { computeMetrics } from "@/lib/analytics/metrics";
import { getStore } from "@/lib/db";
import { MAIN_PERSONAS } from "@/lib/personas";
import { scenariosFor } from "@/lib/personas/scenarios";
import { PersonaAvatar } from "@/components/call/PersonaAvatar";

export const revalidate = 60;

async function loadKpis() {
  try {
    return computeMetrics(await getStore().metricsRows(new Date(Date.now() - 30 * 86400000))).kpis;
  } catch {
    return null;
  }
}

const fmt = (v: number | null | undefined, suffix = "") => (v == null ? "—" : `${v}${suffix}`);

export default async function Home() {
  const k = await loadKpis();
  return (
    <div>
      <section className="mx-auto max-w-7xl px-4 pt-16 pb-12 grid gap-10 lg:grid-cols-[1.2fr_1fr] items-center">
        <div>
          <p className="text-sm font-medium text-navy">Voice AI for Indian banks · Track 1: Voice AI Agent</p>
          <h1 className="mt-3 text-4xl sm:text-5xl font-semibold tracking-tight">One bank. Four native voices.</h1>
          <p className="mt-5 text-lg text-muted max-w-xl">
            AI phone agents for EMI reminders, collections, feedback and loan closure, each with its own persona and Indian voice.
            They handle interruptions and Hinglish, use tools, follow RBI-style fair-practice rules in code, and log every call for analysts.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/try" className="rounded-xl bg-navy px-5 py-3 text-white font-medium shadow-sm hover:bg-blue-900">Talk to an agent</Link>
            <Link href="/try?mode=text" className="rounded-xl border border-line bg-white px-5 py-3 font-medium hover:bg-slate-50">Use Text Mode (free)</Link>
            <Link href="/dashboard" className="rounded-xl px-5 py-3 font-medium text-navy hover:underline">See the dashboard →</Link>
          </div>
        </div>
        <div className="rounded-2xl border border-line bg-white p-6 shadow-sm">
          <p className="text-xs uppercase tracking-wide text-muted">Sample call · Arjun, collections</p>
          <ol className="mt-4 space-y-3 text-sm">
            <li><b className="text-arjun">Arjun:</b> Good day, this is Arjun, an AI assistant from Nova Demo Bank&apos;s collections team. Am I speaking with Rohan?</li>
            <li><b>Rohan:</b> Haan, bolo. Mera cheque bounce ho gaya kya?</li>
            <li><b className="text-arjun">Arjun:</b> Ji, pehle ek chhota verification. Aapka birth year aur registered mobile ke last four digits bata dijiye.</li>
            <li className="text-xs text-ok">✔ Identity verified · ✔ Promise to pay recorded: ₹12,450 on 10 Jan</li>
          </ol>
        </div>
      </section>

      <section aria-label="Live metrics" className="border-y border-line bg-white">
        <div className="mx-auto max-w-7xl px-4 py-6 grid grid-cols-2 md:grid-cols-5 gap-4 text-center">
          {[
            ["Calls (30d)", fmt(k?.calls)],
            ["Promise-to-pay", fmt(k?.promiseToPayPct, "%")],
            ["p50 first token", k?.firstTokenP50Ms != null ? `${k.firstTokenP50Ms} ms` : "—"],
            ["Hard violations", fmt(k?.hardFlags)],
            ["Avg CSAT", fmt(k?.csatAvg, "/5")],
          ].map(([label, value]) => (
            <div key={label}>
              <div className="font-mono text-2xl font-semibold">{value}</div>
              <div className="text-xs text-muted mt-1">{label}</div>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-14">
        <h2 className="text-2xl font-semibold tracking-tight">Meet the desk</h2>
        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {MAIN_PERSONAS.map((p) => {
            const sc = scenariosFor(p.id);
            const featured = sc.find((s) => s.featured) ?? sc[0];
            return (
              <article key={p.id} className="rounded-2xl border border-line bg-white p-5 flex flex-col">
                <PersonaAvatar name={p.name} color={p.color} size={52} />
                <h3 className="mt-4 font-semibold">{p.name}</h3>
                <p className="text-sm" style={{ color: p.color }}>{p.department}</p>
                <p className="mt-2 text-sm text-muted">{p.tagline}</p>
                <ul className="mt-3 text-sm space-y-1 flex-1">
                  {sc.slice(0, 3).map((s) => <li key={s.id}>• {s.title}</li>)}
                  {sc.length > 3 && <li className="text-muted">+ {sc.length - 3} more</li>}
                </ul>
                <Link href={`/try?scenario=${featured.id}`} className="mt-4 rounded-lg border border-line px-3 py-2 text-sm font-medium text-center hover:bg-slate-50">
                  Try {p.name.replace("Mr. ", "")}
                </Link>
              </article>
            );
          })}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 pb-16 grid gap-6 md:grid-cols-3">
        {[
          ["Native-feeling calls", "Twilio ConversationRelay for speech, streaming LLM tokens, barge-in, Indian number formats (lakh/crore), and Hinglish mirroring."],
          ["Guardrails in code", "Identity check before amounts, no OTP/PIN/CVV ever, quiet hours, threat and abuse filters on every streamed chunk."],
          ["Measured, not vibes", "Per-turn latency, fallback rate, compliance flags, post-call sentiment and disposition, plus Kaggle-run simulated evals."],
        ].map(([t, b]) => (
          <div key={t} className="rounded-2xl bg-white border border-line p-6">
            <h3 className="font-semibold">{t}</h3>
            <p className="mt-2 text-sm text-muted">{b}</p>
          </div>
        ))}
        <p className="md:col-span-3 text-sm text-muted">
          Stack: Next.js on Vercel · Twilio Voice JS SDK + ConversationRelay · Groq → Gemini → OpenRouter router · Neon Postgres + Drizzle · Recharts · Kaggle notebooks.
        </p>
      </section>
    </div>
  );
}

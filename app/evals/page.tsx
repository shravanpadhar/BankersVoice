import { readFile } from "node:fs/promises";
import path from "node:path";
import { EmptyState } from "@/components/common/States";
import { RocChart } from "@/components/dashboard/RocChart";

export const metadata = { title: "Evals — BankersVoice" };
export const dynamic = "force-static";

interface EvalResults {
  generated_at: string; simulator_model: string; n_conversations: number; task_success_pct: number;
  hard_violation_rate: number; soft_violation_rate: number; persona_consistency_mean: number; avg_turns: number;
  by_scenario?: { scenario: string; n: number; success_pct: number; hard_violations: number }[];
  by_personality?: { personality: string; n: number; success_pct: number; hard_violations: number }[];
  failures?: { scenario: string; personality: string; reason: string; excerpt: string }[];
}
interface Propensity {
  placeholder?: boolean; roc_auc?: number; pr_auc?: number; brier?: number; lgbm_roc_auc?: number; lgbm_pr_auc?: number;
  n_train?: number; n_test?: number; roc_curve?: { fpr: number[]; tpr: number[] }; feature_importance?: { feature: string; coef: number }[];
}

async function readJson<T>(f: string): Promise<T | null> {
  try { return JSON.parse(await readFile(path.join(process.cwd(), "data", "exports", f), "utf8")) as T; } catch { return null; }
}

export default async function EvalsPage() {
  const [ev, pm] = await Promise.all([readJson<EvalResults>("eval_results.json"), readJson<Propensity>("propensity_model.json")]);
  const model = pm && !pm.placeholder ? pm : null;
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 space-y-10">
      <section>
        <h1 className="text-2xl font-semibold tracking-tight">Voice agent evaluation</h1>
        <p className="text-sm text-muted mt-1">Simulated customers (open model on a Kaggle T4) talk to the deployed agent through Text Mode — the same engine as voice. An LLM judge scores each call. Source: <code>notebooks/03_voice_agent_eval.ipynb</code>.</p>
        {!ev ? <div className="mt-4"><EmptyState title="Eval results not committed yet." body="Run notebooks/03_voice_agent_eval.ipynb on Kaggle and commit data/exports/eval_results.json." /></div> : (
          <>
            <div className="mt-4 grid grid-cols-2 md:grid-cols-5 gap-4">
              {[
                ["Task success", `${ev.task_success_pct}%`], ["Hard violations / call", String(ev.hard_violation_rate)],
                ["Soft violations / call", String(ev.soft_violation_rate)], ["Persona consistency", `${ev.persona_consistency_mean}/5`],
                ["Conversations", String(ev.n_conversations)],
              ].map(([l, v]) => <div key={l} className="rounded-xl border border-line bg-white p-4"><div className="text-xs text-muted">{l}</div><div className="font-mono text-2xl font-semibold mt-1">{v}</div></div>)}
            </div>
            <p className="mt-2 text-xs text-muted">Generated {ev.generated_at} · simulator/judge: {ev.simulator_model} · avg {ev.avg_turns} turns.</p>
            <div className="mt-6 grid gap-6 md:grid-cols-2">
              {ev.by_scenario && <Table title="By scenario" rows={ev.by_scenario.map((r) => [r.scenario, r.n, `${r.success_pct}%`, r.hard_violations])} head={["Scenario", "n", "Success", "Hard"]} />}
              {ev.by_personality && <Table title="By customer personality" rows={ev.by_personality.map((r) => [r.personality, r.n, `${r.success_pct}%`, r.hard_violations])} head={["Personality", "n", "Success", "Hard"]} />}
            </div>
            {ev.failures?.length ? (
              <div className="mt-6">
                <h2 className="font-semibold">Failure examples</h2>
                <ul className="mt-2 space-y-3">{ev.failures.slice(0, 6).map((f, i) => (
                  <li key={i} className="rounded-xl border border-line bg-white p-4 text-sm"><b>{f.scenario}</b> × {f.personality}: {f.reason}<pre className="mt-2 whitespace-pre-wrap text-xs text-muted font-sans">{f.excerpt}</pre></li>
                ))}</ul>
              </div>
            ) : null}
          </>
        )}
      </section>

      <section>
        <h2 className="text-2xl font-semibold tracking-tight">Propensity-to-pay model</h2>
        <p className="text-sm text-muted mt-1">Logistic regression trained on the public “Give Me Some Credit” dataset (LightGBM as a comparison). The app reproduces the LR score in TypeScript (<code>lib/scoring/propensity.ts</code>). Source: <code>notebooks/02_propensity_model.ipynb</code>.</p>
        {!model ? <div className="mt-4"><EmptyState title="Model export not committed yet." body="Run notebooks/02_propensity_model.ipynb and commit data/exports/propensity_model.json." /></div> : (
          <div className="mt-4 grid gap-6 md:grid-cols-[1fr_1fr]">
            <div className="rounded-xl border border-line bg-white p-4">
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div><div className="text-xs text-muted">LR ROC-AUC (holdout)</div><div className="font-mono text-xl font-semibold">{model.roc_auc?.toFixed(3)}</div></div>
                <div><div className="text-xs text-muted">LR PR-AUC</div><div className="font-mono text-xl font-semibold">{model.pr_auc?.toFixed(3)}</div></div>
                <div><div className="text-xs text-muted">LightGBM ROC-AUC</div><div className="font-mono text-xl">{model.lgbm_roc_auc?.toFixed(3) ?? "—"}</div></div>
                <div><div className="text-xs text-muted">Brier score</div><div className="font-mono text-xl">{model.brier?.toFixed(3) ?? "—"}</div></div>
              </div>
              {model.roc_curve && <div className="mt-4"><RocChart fpr={model.roc_curve.fpr} tpr={model.roc_curve.tpr} /></div>}
            </div>
            {model.feature_importance && (
              <Table title="Standardised coefficients (LR)" head={["Feature", "Coef"]}
                rows={[...model.feature_importance].sort((a, b) => Math.abs(b.coef) - Math.abs(a.coef)).map((f) => [f.feature, f.coef.toFixed(3)])} />
            )}
          </div>
        )}
      </section>
    </div>
  );
}

function Table({ title, head, rows }: { title: string; head: string[]; rows: (string | number)[][] }) {
  return (
    <div className="rounded-xl border border-line bg-white overflow-x-auto">
      <h3 className="px-4 pt-4 font-semibold text-sm">{title}</h3>
      <table className="mt-2 w-full text-sm">
        <thead className="text-left text-xs text-muted"><tr>{head.map((h) => <th key={h} className="px-4 py-2">{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i} className="border-t border-line">{r.map((c, j) => <td key={j} className={`px-4 py-2 ${j ? "font-mono" : ""}`}>{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

import { ARCHITECTURE_MERMAID, DATA_FLOW } from "@/lib/architecture";
import { Mermaid } from "@/components/common/Mermaid";

export const metadata = { title: "Architecture — BankersVoice" };

export default function ArchitecturePage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Architecture</h1>
        <p className="text-sm text-muted mt-1">One Next.js deploy on Vercel serves the UI, Twilio webhooks, the ConversationRelay WebSocket and the analytics API. Models run only at the providers; Kaggle is offline compute.</p>
      </div>
      <div className="rounded-2xl border border-line bg-white p-4 overflow-x-auto"><Mermaid chart={ARCHITECTURE_MERMAID} /></div>
      <section>
        <h2 className="text-lg font-semibold">One voice call, step by step</h2>
        <ol className="mt-3 space-y-2 text-sm list-decimal pl-5">{DATA_FLOW.map((s, i) => <li key={i}>{s}</li>)}</ol>
      </section>
    </div>
  );
}

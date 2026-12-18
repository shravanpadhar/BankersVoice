import Link from "next/link";
import { PERSONAS } from "@/lib/personas";
import { scenariosFor } from "@/lib/personas/scenarios";
import { PersonaAvatar } from "@/components/call/PersonaAvatar";

export const metadata = { title: "Personas — BankersVoice" };

export default function PersonasPage() {
  const order = ["priya", "arjun", "meera", "rao", "greeter"] as const;
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Personas</h1>
        <p className="text-sm text-muted mt-1">Each department has its own system prompt, scenario goals, voice and guardrails. All disclose they are AI in the first line.</p>
      </div>
      {order.map((id) => {
        const p = PERSONAS[id];
        const sc = scenariosFor(id);
        return (
          <article key={id} className="rounded-2xl border border-line bg-white p-6 grid gap-6 md:grid-cols-[200px_1fr]">
            <div>
              <PersonaAvatar name={p.name} color={p.color} size={72} />
              <h2 className="mt-3 text-lg font-semibold">{p.name}</h2>
              <p className="text-sm" style={{ color: p.color }}>{p.department}</p>
              <dl className="mt-3 text-xs text-muted space-y-1">
                <div><dt className="inline font-medium">TTS:</dt> <dd className="inline font-mono">{p.voice.ttsProvider} {p.voice.voice}</dd></div>
                <div><dt className="inline font-medium">Hindi:</dt> <dd className="inline font-mono">{p.voice.hindiVoice}</dd></div>
                <div><dt className="inline font-medium">STT:</dt> <dd className="inline font-mono">{p.voice.transcriptionProvider} {p.voice.speechModel} (multi)</dd></div>
              </dl>
            </div>
            <div className="space-y-3 text-sm">
              <p><span className="font-medium">Character:</span> {p.voiceCharacter}</p>
              <p className="rounded-lg bg-slate-50 p-3 italic">“{p.greeting("Ananya", "")}”</p>
              <div>
                <p className="font-medium">Use cases</p>
                <ul className="mt-1 grid sm:grid-cols-2 gap-x-6 gap-y-1">
                  {sc.map((s) => <li key={s.id}><Link className="hover:underline" href={`/try?scenario=${s.id}`}>• {s.title}</Link></li>)}
                </ul>
              </div>
              <p className="text-xs text-muted">Guardrails: identity before amounts · no OTP/PIN/CVV · no threats or third-party mentions · quiet hours 08:00–19:00 IST · handoffs only to {sc[0]?.allowedHandoffs.map((h) => PERSONAS[h].name).join(", ")}.</p>
            </div>
          </article>
        );
      })}
    </div>
  );
}

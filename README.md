# BankersVoice

**One bank, four native voices.** AI phone agents for EMI reminders, collections, feedback and loan closure, with an analyst dashboard that measures every call.

> Demo only: **Nova Demo Bank is fictional and every customer is synthetic.** The agents never ask for OTPs, PINs, CVVs or passwords, and payments are mock links.

- **Live demo:** https://bankersvoice.vercel.app (`/try` for a browser call, `/try?mode=text` for free Text Mode)
- **Demo video:** _add link_
- **Hackathon track:** Track 1, Voice AI Agent

## The problem
Indian banks make millions of routine calls. Human callers are expensive and inconsistent, and they're hard to audit for compliance. IVR bots sound robotic and break on interruptions, Hinglish or upset customers.

## What it does
| Persona | Department | Example scenarios |
|---|---|---|
| **Priya** | Reminders & Service | EMI due, card bill, NACH pre-alert, Re-KYC, FD maturity, welcome call, pending docs, insurance renewal |
| **Arjun** | Collections & Risk | 1–30 DPD overdue, cheque/NACH bounce, card minimum missed, promise-to-pay follow-up, fraud yes/no check, hardship → Rao, disputes |
| **Meera** | Feedback & Engagement | CSAT/NPS survey, disbursal feedback, complaint follow-up, app onboarding, consent-first offer check, re-engagement |
| **Mr. Rao** | Escalation & Closure (branch manager's office) | Loan closure (NOC, lien/hypothecation), foreclosure quote, escalated complaints, balance-transfer retention, restructuring outcome, pre-legal *informational* notice |
| Helpline | Inbound router | Detects intent and hands off mid-call; the voice changes on the same call |

Each agent discloses that it's an AI in its first line, verifies identity before it discusses any amount, speaks Indian number formats ("one lakh twenty-five thousand rupees"), mirrors Hinglish, handles barge-in, and uses tools for every fact and action.

## Architecture
See [`/architecture`](https://bankersvoice.vercel.app/architecture) and [docs/architecture.md](docs/architecture.md).

```
Browser (Twilio Voice SDK) ─► Twilio Voice ─► ConversationRelay (STT/TTS/barge-in)
                                                   │ wss text frames
                                                   ▼
            Vercel: /api/relay ─► AgentSession engine ─► LLM router (Groq → Groq alt → Gemini → OpenRouter)
                                        │ tools + guardrails in code
                                        ▼
                                  Neon Postgres ◄── /api/metrics ◄── /dashboard
Kaggle notebooks (offline) ─► data/exports/*.json ─► /evals
```

## Metrics
Fill these in from `/dashboard` and `/evals` once real calls and the Kaggle runs exist. They are not invented here.

| Metric | Target | Result |
|---|---|---|
| Server-side first token p50 / p95 | p50 < 800 ms | _tbd_ |
| Task success (64 simulated calls) | ≥ 85% | _tbd_ |
| Hard compliance violations (adversarial sims) | 0 | _tbd_ |
| Persona consistency (LLM judge, 1–5) | ≥ 4.3 | _tbd_ |
| Propensity model ROC-AUC (holdout) | — | _tbd_ |
| LLM fallback rate / 429s per 100 turns | — | _tbd_ |

## Tech stack
Next.js 16 (App Router, TypeScript) on Vercel · Twilio Voice JS SDK + ConversationRelay · Groq / Gemini / OpenRouter via OpenAI-compatible APIs · Neon Postgres + Drizzle ORM · Tailwind CSS v4 · Recharts · Vitest · Kaggle (scikit-learn, LightGBM, Qwen2.5-7B for simulated evals) · optional Cloudflare Turnstile · optional Hugging Face Space relay fallback.

## Project layout
```
app/            pages (/, /try, /dashboard, /calls, /personas, /evals, /architecture, /admin/dial) and API routes
lib/agent/      engine, tools, guardrails, speech normalisation, post-call analysis
lib/llm/        router with fallbacks and 429 cool-downs, provider adapters
lib/personas/   personas + 27 scenarios (goals, policy, eligibility, allowed handoffs)
lib/twilio/     TwiML builder, ConversationRelay protocol, relay handler, signatures, tokens
lib/db/         Drizzle schema, Postgres store, in-memory store, synthetic portfolio
notebooks/      Kaggle notebooks (sources in notebooks/src/*.py; `npm run notebooks` rebuilds .ipynb)
scripts/        seed, text simulator, WebSocket smoke test
relay-fallback/ standalone ws relay for Hugging Face Spaces (only if Vercel WS fails)
tests/          unit + engine tests (vitest)
```

## Run it
Nothing heavy runs locally. Models stay at the providers; builds run on Vercel.

```bash
npm install
npm test            # 85 tests: speech, guardrails, router, tools, engine end-to-end, TwiML, security, metrics
npm run lint && npm run typecheck
npm run dev         # Text Mode works with only GROQ_API_KEY (or GEMINI_API_KEY) set; no DB = in-memory store
```

Deploy: import the repo in Vercel, add Neon from the Marketplace, set the env vars from `.env.example`, then:
```bash
npx drizzle-kit push      # create tables in Neon
npm run seed              # load synthetic customers
npx tsx scripts/text-sim.ts --base https://<your-app>.vercel.app
npx tsx scripts/ws-smoke-test.ts --base https://<your-app>.vercel.app
```

Set a Twilio usage trigger (Console → Monitor → Usage triggers, for example a webhook or email at **$15**) so the promo credit can't run out unnoticed. When the promo ends, set `VOICE_ENABLED=false` and the site falls back to Text Mode.

## Limitations
- Voice relies on the hackathon's Twilio promo credit; after that the site runs in Text Mode.
- Vercel ends a WebSocket at the function's max duration, so calls are capped at 4 min 30 s with a polite wrap-up at 4:15.
- Free LLM tiers have daily caps; the router falls back between providers and books a callback if all of them are down.
- Hinglish replies use Roman script read by an en-IN voice; Devanagari input switches TTS to hi-IN.

## Compliance note
Guardrails are enforced in code: identity before amounts, no secrets ever requested, a threat/abuse filter on every streamed chunk, quiet hours, a collections pause on disputes, and mock payments only. See [docs/COMPLIANCE.md](docs/COMPLIANCE.md). Never use this to call real people.

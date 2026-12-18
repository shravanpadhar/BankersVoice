# PROJECT_END_TO_END.md — BankersVoice

> **For the developer:** this file is the full spec. Build the project phase by phase (Section 11). Do not skip the "How to test" and "Done when" checks. If anything here conflicts with current official docs (Twilio, Vercel, Groq, Gemini, Neon), **the docs win**: check them before writing integration code, update this file's notes, and tell the owner what changed.
>
> **Owner:** Shravan (GitHub: `shravanpadhar`). Laptop: Intel i5-7200U, 12 GB RAM, no GPU, Windows. **Never ask the owner to run models, Docker, or heavy builds locally.** Use Vercel preview deploys, Kaggle notebooks and (optionally) GitHub Codespaces instead.

---

## 0. Changes made to the original brief (read first)

These parts of the original idea conflicted with the hackathon rules, the "free only" limit, or banking/safety rules. They have been changed as follows:

| Original idea | Problem | Change in this spec |
|---|---|---|
| "Manager voice (with manager's permission)" — clone a real manager's voice | Voice cloning isn't free (ElevenLabs cloning needs a paid plan). Making a customer believe the real manager is personally calling would be deceptive, even with the manager's permission | The 4th persona is **"Mr. Rao, Branch Manager's Office"**, using a distinct senior stock voice. It says up front that it's Nova Demo Bank's AI assistant *speaking on behalf of* the branch manager. A consent-gated voice-clone slot is listed under **Later** (paid, needs written consent) |
| Real bank, real customers | Impersonating a real bank or calling real borrowers isn't allowed for a demo | Fictional **"Nova Demo Bank"**, with synthetic customers only. Every page shows a "Demo — fictional bank, synthetic data" badge |
| Collecting EMI payment on the call | Card numbers, UPI PINs and OTPs must never be spoken to a bot | The agent never asks for an OTP, PIN, CVV, full card number or password. It "sends" a **mock payment link** that appears on the dashboard |
| "Male serious voice" for overdue/bounce | Recovery calls must not threaten or harass (RBI fair-practice norms for recovery) | Arjun is **firm, factual and respectful**. Guardrails block threats, abuse, shaming and calls outside 08:00–19:00 IST |
| "Use all free tools" with Twilio Conversation Relay | The hackathon doc says free trials don't include Conversation Relay | Use the **hackathon's $25 promo code** (free, no card) to upgrade. After the code expires (Jan 25, 2027, 5 pm PT), the live site falls back to **Text Demo Mode**, so the portfolio keeps working for free forever |
| Deploy everything on Vercel | Vercel Functions now support WebSockets, but a connection closes when the function hits its max duration (default 5 min) | The voice relay runs on Vercel. **Calls are capped at 4 min 30 s** with a polite wrap-up. A standalone relay (`relay-fallback/`) can go on Hugging Face Spaces (Docker, free) if Vercel's WebSockets misbehave |
| Track | These personas get real work done (reminders, promises to pay, closures) | Submit to **Track 1: Voice AI Agent**. The persona engine is the differentiator ("one bank, four native voices"). It can also be pitched as Track 2, but Track 1 judging fits better |
| Product name | "Nova Analyst" described a data-analyst agent, not a bank voice desk | Product named **BankersVoice**: AI voice agents *plus* an analyst dashboard (promise-to-pay rate, sentiment, compliance, latency). Separate new repo: `shravanpadhar/BankersVoice` |

---

## 1. Project name

**BankersVoice**
Tagline: *One bank, four native voices. AI phone agents for reminders, collections, feedback and loan closure, with an analyst dashboard that measures every call.*

---

## 2. Main idea, problem and goal

**Problem.** Indian banks and NBFCs make millions of routine calls: EMI reminders, bounce follow-ups, surveys, closure confirmations. Human callers cost a lot, give inconsistent quality, and are hard to audit for compliance. Generic IVR bots sound robotic and can't handle interruptions, Hinglish or emotional customers.

**Idea.** A voice-AI call desk where each banking department has its **own persona and native-sounding Indian voice**. The agent speaks naturally (short sentences, Indian number format, Hinglish when the customer uses it, handles interruptions), uses tools (verify identity, record a promise to pay, schedule a callback, send a payment link, hand off to another department), and logs everything for analysts.

**Goal (resume + hackathon).**
1. A live, deployed demo where a judge can **click "Call" in the browser** and talk to any of the four personas.
2. An **analytics dashboard** with real metrics from real calls.
3. **Kaggle notebooks** with a propensity-to-pay model (AUC reported) and an **automated evaluation** of the voice agent using simulated customers (compliance-violation rate, task success, persona consistency).
4. Clean GitHub repo, CI, README with an architecture diagram and a metrics table.

**Success metrics to capture (fill these in the README with real numbers):**
- Server-side time to first token, p50/p95 (target p50 < 800 ms)
- Task success rate on simulated calls (target ≥ 85%)
- Compliance-violation rate on adversarial simulations (target 0 hard violations)
- Persona consistency score (LLM judge, 1–5, target ≥ 4.3)
- Propensity model ROC-AUC on holdout
- LLM fallback rate and 429 count per 100 turns

---

## 3. Users, features, scope

### 3.1 Users
| User | What they look at |
|---|---|
| Hackathon judges | `/try` browser call, demo video, architecture |
| AI/ML engineers, AI engineers | LLM router, tool calling, streaming relay, eval harness, latency metrics |
| Data scientists | Propensity model notebook, eval methodology, metrics |
| Data / business analysts | `/dashboard` KPIs, call drill-down, persona comparison |
| HR / recruiters | Landing page, README summary, demo video |

### 3.2 The four personas and their use cases

| Persona | Voice | Department | Use cases (scenarios) |
|---|---|---|---|
| **Priya** | Female, warm, polite, Indian English (Hindi when needed) | Reminders & Service | 1. EMI due reminder (3 days before)  2. Credit card bill due reminder  3. **NACH/auto-debit pre-alert** (balance looks low before debit date)  4. **Re-KYC due** reminder (visit branch / video KYC)  5. **FD maturity** reminder (renew / payout choice)  6. Loan **welcome call** (confirm EMI amount, date, mandate)  7. Pending loan documents reminder  8. Insurance premium renewal reminder |
| **Arjun** | Male, calm, serious, firm, respectful | Collections & Risk | 1. **EMI overdue** (1–30 days past due)  2. **Cheque / NACH bounce** (charges explained factually)  3. Credit card minimum due missed  4. **Promise-to-pay follow-up** (customer promised, didn't pay)  5. **Suspicious transaction verification** (yes/no only, never an OTP) → card block  6. Hardship → offer restructuring review (hands off to Rao)  7. Dispute raised by customer → creates ticket, pauses calls |
| **Meera** | Female, friendly, upbeat | Feedback & Engagement | 1. Post-branch-visit **CSAT / NPS survey**  2. Loan disbursal experience feedback  3. **Complaint-resolution follow-up** ("was it fixed?")  4. Mobile app onboarding help (feature walkthrough)  5. Pre-approved offer **interest check** (consent first, no hard selling)  6. Lapsed digital user re-engagement |
| **Mr. Rao** | Male, senior, warm, authoritative (AI on behalf of the branch manager's office) | Escalation & Closure | 1. **Final loan closure call**: confirm zero balance, NOC dispatch, lien / hypothecation removal steps  2. **Foreclosure quote** explanation  3. **Escalated complaint callback**  4. **Balance-transfer retention** (customer wants to move the loan)  5. Restructuring review outcome  6. Final pre-legal *informational* notice (facts and options only, no threats) |

**Inbound router (bonus, strong demo):** "Nova Demo Bank helpline". A neutral greeter detects intent and **hands off mid-call** to the right persona ("Let me connect you to Arjun from our collections team"). The voice changes on the same call.

### 3.3 Must-have features (MVP)
1. Browser calling (Twilio Voice JS SDK): pick scenario + synthetic customer → talk live.
2. Twilio **Conversation Relay** for STT/TTS/turn-taking; per-persona `voice`, `ttsProvider`, `language`.
3. Persona engine: system prompt per persona + scenario goal + bank policy + speech-style rules.
4. Tool calling: `verify_identity`, `get_account_summary`, `record_promise_to_pay`, `schedule_callback`, `send_payment_link` (mock), `record_survey`, `raise_ticket`, `handoff_to_persona`, `end_call`.
5. Code-level guardrails: identity check before any amounts are spoken, quiet hours, banned phrases, never ask for OTP/PIN/CVV, AI disclosure in the first line.
6. Indian speech normalisation: ₹1,25,000 → "one lakh twenty-five thousand rupees"; dates → "the fifth of January"; account numbers → "ending in four three two one".
7. Hinglish: if the customer speaks Hindi/Hinglish, switch language (Conversation Relay language update) and mirror their register.
8. LLM router with fallbacks (Groq → Groq alt model → Gemini → OpenRouter free) and 429 cool-downs.
9. **Text Demo Mode** (`/try?mode=text`): same agent engine, typed chat, $0 cost. Used for development and after the Twilio promo expires.
10. Post-call analysis (summary, sentiment, disposition, compliance flags) saved to the DB.
11. Dashboard: KPIs, charts, call list, call detail (transcript, tool calls, per-turn latency).
12. `/evals` page showing Kaggle results (static JSON committed to the repo).
13. Abuse protection: per-IP daily call limit, 4.5-minute cap, PSTN dialing only to allowlisted numbers, admin passcode.

### 3.4 Later (nice to have)
- Consent-gated voice clone for the manager persona (paid ElevenLabs plan + written consent stored).
- Marathi / Tamil voices (Conversation Relay defaults to Google STT for several Indian languages).
- SMS payment links (costs Twilio credit).
- Conversation memory across calls ("Last week you said you'd pay on the 10th").
- Twilio Conversation Intelligence integration.
- Campaign scheduler (batch outbound calls to a list, quiet-hours aware).

### 3.5 Out of scope
- Real customers, real bank data, real payments.
- Live human-agent transfer (the agent says a human will call back and creates a ticket).
- Running any AI model locally or on Vercel.
- Mobile apps.
- DND/TRAI telemarketing registration (demo only; never cold-call real people).

---

## 4. Tech stack (reason + free limits)

> Free limits change often. **Re-check each provider's limits page before Phase 2 and record what you found in `docs/LIMITS.md`.**

| Layer | Choice | Why | Free limit / cost (verify) |
|---|---|---|---|
| Voice transport | **Twilio Conversation Relay** (`<Connect><ConversationRelay>`) | Recommended by the hackathon; Twilio handles STT, TTS, interruptions and turn-taking; we exchange text over a WebSocket | Needs an upgraded account → hackathon **$25 promo** (request by Jan 22, 2027; expires Jan 25, 2027, 5 pm PT). Check Voice + Conversation Relay pricing for per-minute cost |
| Browser calling | **Twilio Voice JS SDK** | Cheaper than PSTN; judges can call from the website | Billed per minute from the promo credit |
| TTS voices | Conversation Relay providers: **Google, Amazon (Polly), ElevenLabs** | Native Indian voices (en-IN, hi-IN) without a separate TTS key | Included via Twilio; check whether ElevenLabs voices cost extra |
| STT | Conversation Relay default (Deepgram `nova-3-general`, incl. `multi`) | Good Hinglish handling with `multi` | Via Twilio |
| LLM (primary) | **Groq** (OpenAI-compatible API, streaming + tools) | Lowest latency → feels native on a call | Free tier, no card; per-model daily caps (reports say these were cut in Dec 2026; check the console Limits page) |
| LLM (fallback) | **Google Gemini API** (Flash-Lite / Flash) | Second provider for resilience; also used for post-call analysis (not latency-critical) | Free tier, low RPM; preview models more restricted |
| LLM (3rd fallback) | **OpenRouter** free models (`:free`) | Last resort | Free with small daily cap; check current numbers |
| App + API + WebSocket | **Next.js (App Router, TypeScript) on Vercel Hobby** | One deploy for frontend, API routes and the WS relay; owner already uses Vercel | Free; WebSocket closes at the function's max duration (default 5 min) → 4.5-minute call cap |
| DB | **Neon Postgres** (free, via Vercel Marketplace) + **Drizzle ORM** + `@neondatabase/serverless` | Serverless-friendly, no card, SQL for analysts | Free plan storage/compute limits; scale-to-zero (first query may be slow) |
| Charts | **Recharts** | Light, React-native | Free |
| UI | **Tailwind CSS + shadcn/ui** (copy-in components) | Fast, accessible primitives | Free |
| Bot protection (optional) | **Cloudflare Turnstile** | Stops bots burning Twilio credit | Free |
| Heavy compute | **Kaggle notebooks** (GPU when needed) | Training, synthetic data, eval simulations; outputs committed as JSON/CSV | Free weekly GPU quota |
| CI | **GitHub Actions** | Lint, typecheck, unit tests | Free for public repos |
| Fallback relay host | **Hugging Face Spaces (Docker, CPU basic)** | Only if Vercel WebSockets fail; holds long WebSocket connections | Free; sleeps when idle |

**Not used, and why:** Deepgram/ElevenLabs direct keys (Conversation Relay already includes STT/TTS); local Whisper/Kokoro (laptop too slow); Colab/Kaggle for serving (sessions die; the live app must not depend on them).

---

## 5. Architecture

### 5.1 Diagram

```mermaid
flowchart LR
  subgraph Client
    B[Browser /try\nTwilio Voice JS SDK]
    D[Dashboard /dashboard /calls]
    P[Phone - allowlisted numbers only]
  end

  subgraph Twilio
    TV[Twilio Voice]
    CR[Conversation Relay\nSTT + TTS + interruptions]
  end

  subgraph Vercel["Vercel - Next.js app"]
    TOK[/api/token/]
    TW[/api/twiml/voice\nreturns ConversationRelay TwiML/]
    ACT[/api/twiml/action\nhandoff + reconnect/]
    ST[/api/twiml/status/]
    WS[/api/relay  WebSocket\nAgent Engine/]
    CHAT[/api/chat  text mode SSE/]
    API[/api/calls /api/metrics\n/api/customers/]
    DIAL[/api/dial admin/]
  end

  subgraph AI["LLM providers - free tiers"]
    G1[Groq primary]
    G2[Gemini fallback]
    G3[OpenRouter free]
  end

  DB[(Neon Postgres)]
  K[Kaggle notebooks\noffline only] -->|commit JSON/CSV| REPO[(GitHub repo\ndata/exports)]
  REPO --> Vercel

  B -->|token| TOK
  B -->|call| TV
  P <--> TV
  DIAL -->|REST create call| TV
  TV -->|webhook| TW
  TW -->|TwiML| TV
  TV --> CR
  CR <-->|wss text frames| WS
  CR -->|session ends| ACT
  TV -->|status| ST
  WS --> G1
  WS -.fallback.-> G2
  WS -.fallback.-> G3
  WS --> DB
  CHAT --> G1
  CHAT --> DB
  D --> API --> DB
```

### 5.2 Data flow (one voice call)

1. Judge opens `/try`, picks **scenario** (e.g., "EMI overdue — Arjun") and **customer** (synthetic), passes Turnstile.
2. Browser calls `POST /api/token` → gets a Twilio Access Token (Voice grant, 10-minute TTL).
3. `device.connect({ params: { scenario, customerId, sessionToken } })` → Twilio hits `POST /api/twiml/voice` (signature validated).
4. Server creates a `call_sessions` row, picks persona config, returns TwiML:
   `<Connect action=".../api/twiml/action?sid=..."><ConversationRelay url="wss://.../api/relay?st=<signed>" ttsProvider="..." voice="..." language="en-IN" transcriptionProvider="..." interruptible="any" welcomeGreeting="<persona greeting with AI disclosure>" /></Connect>`
5. Conversation Relay opens the WebSocket → sends `setup`. The engine loads session + persona + customer.
6. Customer speaks → Conversation Relay sends `prompt` (`voicePrompt`). The engine:
   - runs pre-checks (quiet hours, call-time budget, banned-intent check),
   - builds messages (system prompt + state + history),
   - streams the LLM with tools via the router,
   - runs tool calls server-side (guardrails enforced in code), loops if needed,
   - normalises text for speech and streams `{"type":"text","token":...,"last":false}` frames, then `last:true`,
   - logs the turn with timings (`t_prompt_received`, `t_first_token`, `t_last_token`, model used, fallback flag).
7. `interrupt` message → cancel the LLM stream (AbortController), store the spoken-so-far text, continue.
8. Handoff → engine sends `{"type":"end","handoffData":"{\"next\":\"rao\",...}"}` → Twilio calls `/api/twiml/action` → server returns new ConversationRelay TwiML with Rao's voice and a context summary. If Conversation Relay supports changing the voice in-session (see "Update configuration mid-call" in the docs), prefer that and keep the `end` + action route as the fallback.
9. At 4:15 elapsed the engine wraps up politely; at 4:30 it sends `end`.
10. Call ends → status callback → `after()`/`waitUntil` runs post-call analysis with Gemini → `call_outcomes`, `compliance_flags`.
11. Dashboard reads from Neon (polling every 2 s on the live call page).

---

## 6. Folder structure

```
bankersvoice/
├── PROJECT_END_TO_END.md          # this file
├── README.md                      # resume-facing summary, metrics table, demo GIF/video link
├── .env.example                   # names only, no values
├── .gitignore                     # .env*, node_modules, .vercel, *.local
├── package.json
├── next.config.ts
├── tsconfig.json
├── tailwind.config.ts
├── drizzle.config.ts
├── vitest.config.ts
├── .github/workflows/ci.yml
├── docs/
│   ├── LIMITS.md                  # free limits found during build (dated)
│   ├── COMPLIANCE.md              # guardrail rules + sources
│   ├── DEMO_SCRIPT.md             # 3-min demo video script
│   └── architecture.md            # mermaid copy
├── app/
│   ├── layout.tsx
│   ├── page.tsx                   # landing
│   ├── try/page.tsx               # browser call + text mode
│   ├── dashboard/page.tsx
│   ├── calls/page.tsx
│   ├── calls/[id]/page.tsx
│   ├── personas/page.tsx
│   ├── evals/page.tsx
│   ├── architecture/page.tsx
│   ├── admin/dial/page.tsx        # passcode-protected outbound PSTN
│   └── api/
│       ├── health/route.ts
│       ├── token/route.ts
│       ├── twiml/voice/route.ts
│       ├── twiml/action/route.ts
│       ├── twiml/status/route.ts
│       ├── relay/route.ts         # WebSocket (Node runtime)
│       ├── chat/route.ts          # text mode, SSE
│       ├── calls/route.ts
│       ├── calls/[id]/route.ts
│       ├── customers/route.ts
│       ├── metrics/route.ts
│       └── dial/route.ts
├── components/
│   ├── call/CallPanel.tsx  TranscriptStream.tsx  PersonaAvatar.tsx  MicCheck.tsx  CallTimer.tsx
│   ├── dashboard/KpiCard.tsx  PersonaChart.tsx  LatencyChart.tsx  OutcomeFunnel.tsx
│   ├── calls/CallTable.tsx  TurnTimeline.tsx  ToolCallCard.tsx  ComplianceBadge.tsx
│   ├── common/DemoBadge.tsx  EmptyState.tsx  ErrorState.tsx  Skeleton.tsx
│   └── ui/                        # shadcn components
├── lib/
│   ├── config.ts                  # reads + validates env with zod
│   ├── db/schema.ts  client.ts  queries.ts
│   ├── llm/router.ts  providers/groq.ts  providers/gemini.ts  providers/openrouter.ts  types.ts  cooldown.ts
│   ├── personas/index.ts  priya.ts  arjun.ts  meera.ts  rao.ts  greeter.ts  scenarios.ts
│   ├── prompts/system.ts  postcall.ts  styleRules.ts
│   ├── agent/engine.ts  tools.ts  guardrails.ts  speech.ts  state.ts
│   ├── twilio/twiml.ts  signature.ts  token.ts  relayProtocol.ts
│   ├── analytics/metrics.ts
│   ├── security/rateLimit.ts  sessionToken.ts  passcode.ts  turnstile.ts
│   └── scoring/propensity.ts      # loads data/exports/propensity_model.json
├── data/
│   ├── seed/customers.json        # synthetic (generated by scripts/seed.ts until Kaggle export exists)
│   └── exports/                   # from Kaggle: propensity_model.json, portfolio.csv, eval_results.json
├── scripts/
│   ├── seed.ts                    # loads customers into Neon
│   ├── ws-smoke-test.ts           # fakes Conversation Relay messages against /api/relay
│   └── text-sim.ts                # runs N text conversations through the engine
├── notebooks/
│   ├── 01_synthetic_portfolio.ipynb
│   ├── 02_propensity_model.ipynb
│   └── 03_voice_agent_eval.ipynb
├── relay-fallback/                # only if Vercel WS fails
│   ├── Dockerfile  package.json  server.ts   # same engine, plain `ws` server, port 7860
└── tests/
    ├── speech.test.ts  guardrails.test.ts  router.test.ts  tools.test.ts  relayProtocol.test.ts  twiml.test.ts
```

---

## 7. Database design and API endpoints

### 7.1 Tables (Drizzle / Postgres)

```
customers
  id uuid pk, full_name text, preferred_language text ('en-IN'|'hi-IN'|'multi'),
  phone_masked text, dob_year int, mobile_last4 text,          -- used for identity check
  segment text, risk_score real, risk_band text ('low'|'med'|'high'),
  created_at timestamptz

loans
  id uuid pk, customer_id fk, product text ('home'|'car'|'personal'|'card'),
  account_last4 text, principal_inr int, outstanding_inr int, emi_inr int,
  emi_due_day int, days_past_due int, last_bounce_date date null,
  bounce_charge_inr int, status text ('active'|'overdue'|'closed'|'foreclosure_requested'),
  fd_maturity_date date null, kyc_due_date date null

call_sessions
  id uuid pk, twilio_call_sid text unique null, mode text ('voice'|'text'),
  scenario_id text, persona_id text, customer_id fk, started_at, ended_at,
  duration_s int, end_reason text, handoff_chain text[], caller_ip_hash text,
  identity_verified bool default false, language_final text

turns
  id bigserial pk, session_id fk, idx int, role text ('user'|'assistant'|'tool'),
  persona_id text, text text, tool_name text null, tool_args jsonb null, tool_result jsonb null,
  interrupted bool default false, model text null, fallback_used bool default false,
  t_prompt_ms int null, t_first_token_ms int null, t_total_ms int null, created_at

call_outcomes
  session_id pk fk, disposition text ('ptp'|'paid'|'callback'|'dispute'|'refused'|'survey_done'|
  'closure_confirmed'|'no_contact'|'system_unavailable'|'other'),
  ptp_date date null, ptp_amount_inr int null, csat int null, nps int null,
  sentiment text ('pos'|'neu'|'neg'), summary text, next_action text

compliance_flags
  id bigserial pk, session_id fk, turn_idx int, rule text, severity text ('hard'|'soft'), detail text

tickets
  id bigserial pk, session_id fk, customer_id fk, type text, description text, status text, created_at

payment_links   -- mock
  id bigserial pk, session_id fk, loan_id fk, amount_inr int, url text, created_at

demo_usage
  id bigserial pk, ip_hash text, day date, calls int, text_sessions int
```

Indexes: `turns(session_id, idx)`, `call_sessions(started_at)`, `call_sessions(persona_id)`, `demo_usage(ip_hash, day)` unique.

### 7.2 API endpoints

| Method | Path | Purpose | Auth |
|---|---|---|---|
| GET | `/api/health` | env + DB + provider check (no secrets in output) | public |
| POST | `/api/token` | Twilio Voice access token; checks Turnstile + daily limit; creates signed `sessionToken` | public, rate-limited |
| POST | `/api/twiml/voice` | Returns ConversationRelay TwiML for scenario/persona | Twilio signature |
| POST | `/api/twiml/action` | Handles session end: handoff → new TwiML; else `<Hangup/>` | Twilio signature |
| POST | `/api/twiml/status` | Call status → finalise session, trigger post-call analysis | Twilio signature |
| GET (upgrade) | `/api/relay?st=` | WebSocket agent engine | signed short-lived `st` + Twilio signature header if present |
| POST | `/api/chat` | Text mode turn (SSE stream) | public, rate-limited |
| GET | `/api/customers` | Synthetic customers for picker (masked) | public |
| GET | `/api/calls` | Paginated sessions with outcome | public (demo data) |
| GET | `/api/calls/[id]` | Session + turns + flags + outcome | public |
| GET | `/api/metrics?range=7d` | KPIs + chart series | public |
| POST | `/api/dial` | Outbound PSTN call to allowlisted number | `ADMIN_PASSCODE` |

All inputs validated with **zod**. All Twilio webhooks verified with `twilio.validateRequest` using `PUBLIC_BASE_URL` + path (not `req.url`, which can differ behind Vercel's proxy).

---

## 8. AI design

### 8.1 Models
| Use | Model (configurable in `lib/config.ts`) | Notes |
|---|---|---|
| Live call turns | Groq: fast model with tool calling (e.g., `openai/gpt-oss-20b`), alt: `openai/gpt-oss-120b` | **Call Groq `GET /openai/v1/models` and the docs at build time; pick current free models that support tools + streaming** |
| Fallback | Gemini Flash-Lite / Flash (current free-tier model) | via `@google/genai` |
| Last resort | OpenRouter `:free` model with tools | optional key |
| Post-call analysis | Gemini Flash (JSON mode) | not latency-critical |
| Eval (Kaggle) | Customer simulator + judge: open model on Kaggle GPU (e.g., Qwen2.5-7B-Instruct) | avoids burning API quotas |

Settings for live turns: `temperature 0.5`, `max_tokens 160`, streaming on, `tool_choice auto`.

### 8.2 Prompt structure (`lib/prompts/system.ts`)

Build the system prompt from blocks, in this order:

```
[IDENTITY] You are {persona.name}, an AI voice assistant for Nova Demo Bank's {persona.department} team.
           {persona.voiceCharacter}
[DISCLOSURE] You already told the customer you're an AI assistant in the greeting. If asked, confirm it.
[GOAL] Scenario: {scenario.title}. Goal: {scenario.goal}. Success = {scenario.successCriteria}.
[CUSTOMER FACTS] {only non-sensitive facts until identity_verified=true; amounts/dates after}
[POLICY] Bank rules for this scenario: {scenario.policy}
[SPEECH STYLE]
 - This is a phone call. Plain spoken sentences only. No lists, markdown, emojis or brackets.
 - Max 2 short sentences per reply (under 25 words) unless explaining charges or closure steps.
 - Ask ONE question at a time. Wait for the answer.
 - Use Indian English naturally. Use "ji" at most once every few turns, only with elders/formal tone.
 - If the customer speaks Hindi or Hinglish, reply in the same mix. Keep numbers in English words if they did.
 - Never read IDs fully. Say "account ending in" plus 4 digits.
 - If interrupted, don't repeat everything; continue from what matters.
 - Acknowledge emotion briefly before facts ("I understand this is stressful.").
[COMPLIANCE — never break]
 - Never ask for OTP, PIN, CVV, password or full card/account number. If the customer tries to share one, stop them.
 - No threats, insults, shaming, or mention of contacting family/employer/police.
 - Don't discuss the debt until identity is verified with the verify_identity tool.
 - If the customer disputes the debt or asks to stop calls, call raise_ticket and end politely.
 - If you don't know, say so and offer a callback. Never invent figures; use tool results only.
[TOOLS] Use tools for every fact and every action. After a tool call, speak the result naturally.
[HANDOFF] If the need belongs to another department, call handoff_to_persona with a one-line reason.
```

Persona `voiceCharacter` examples:
- **Priya:** "Warm, patient, polite. Smiles in her voice. Short, helpful sentences."
- **Arjun:** "Calm, serious and firm, always respectful. States facts and consequences plainly, then offers options. Never raises tone."
- **Meera:** "Friendly and light. Thanks people often. Keeps surveys quick and never pushes."
- **Mr. Rao:** "Senior, reassuring, unhurried. Speaks for the branch manager's office. Takes ownership and summarises next steps clearly."

Greetings (`welcomeGreeting`, ≤ 2 sentences, includes AI disclosure), e.g. Arjun:
"Good afternoon, this is Arjun, an AI assistant from Nova Demo Bank's collections team. Am I speaking with {first_name}?"

### 8.3 Tools (`lib/agent/tools.ts`) — guardrails enforced in code

| Tool | Args | Server rule |
|---|---|---|
| `verify_identity` | `dob_year`, `mobile_last4` | Max 2 tries; on fail → end politely, disposition `no_contact` |
| `get_account_summary` | `loan_ref?` | **Refuses unless `identity_verified`** |
| `record_promise_to_pay` | `date`, `amount_inr` | Date within 30 days; amount ≤ outstanding |
| `schedule_callback` | `datetime_ist`, `reason` | Must fall within 08:00–19:00 IST |
| `send_payment_link` | `amount_inr` | Creates mock link row; returns "sent to your registered mobile" |
| `record_survey` | `csat 1–5`, `nps 0–10`, `comment?` | — |
| `raise_ticket` | `type`, `description` | Pauses further collection calls for the customer (flag) |
| `handoff_to_persona` | `persona_id`, `reason` | Allowed transitions defined in `scenarios.ts` |
| `end_call` | `disposition`, `summary` | Sends Conversation Relay `end` after the final line plays |

### 8.4 Guardrails (`lib/agent/guardrails.ts`)
- **Pre-LLM:** quiet hours for outbound (08:00–19:00 IST, else refuse to dial); call-time budget; customer has open dispute → collections scenarios blocked.
- **Post-LLM, before speaking (streaming filter):** regex + word list for OTP/PIN/CVV requests, threats ("legal action will be taken against your family", "police", "jail"), abusive words. On a hit: drop the chunk, log a `hard` flag, replace with a safe line.
- **Soft flags:** reply > 40 words, more than one question, amount spoken before verification (should be impossible).

### 8.5 Speech normalisation (`lib/agent/speech.ts`)
- INR with the Indian system: 125000 → "one lakh twenty-five thousand rupees"; 12500000 → "one crore twenty-five lakh rupees".
- Dates: `2027-01-05` → "the fifth of January".
- Account refs: digits spoken individually.
- Strip markdown/emojis; turn "EMI" into "E M I" only if the chosen voice mispronounces it (configurable per voice).
- Hindi mode: keep the same number words the customer used.
- Chunking: flush tokens to Twilio on punctuation or every ~8 words for natural prosody.

### 8.6 Native-feel checklist
- Use `welcomeGreeting` so the first audio plays immediately (no LLM wait).
- Stream tokens; target first token < 800 ms.
- `interruptible` on; on `interrupt`, abort the stream and store what was actually spoken.
- Language switching: on detecting Devanagari or common Hindi words in `voicePrompt`, send a language update to `hi-IN`/`multi` (verify the message format in "Update configuration mid-call").
- Per-persona voice tuning in `lib/personas/*.ts`: `ttsProvider`, `voice`, `language`, optional ElevenLabs speed/stability settings if supported.
- Voice selection: the owner picks voices in Twilio's Conversation Relay voice tool. Start with the en-IN / hi-IN defaults Twilio lists, then pick 2 female + 2 male Indian voices that sound clearly different. Store the IDs in config, not the prompt.

### 8.7 Errors and rate limits (`lib/llm/router.ts`)
- Order: `GROQ_MODEL_PRIMARY` → `GROQ_MODEL_ALT` → `GEMINI_MODEL` → `OPENROUTER_MODEL`.
- On 429: read `retry-after` / `x-ratelimit-reset-*`; put that model in cool-down (in-memory map plus a `provider_cooldowns` row so other instances see it).
- On timeout (no first token in 2.5 s): abort, try the next provider; speak a filler first ("One moment, let me check.") so there's no dead air.
- All providers down → speak "Sorry, I'm having trouble right now. I'll arrange a callback." → `schedule_callback` default → `end_call('system_unavailable')`.
- Log `model`, `fallback_used`, latency on every turn.
- Daily budget guard: `DAILY_CALL_LIMIT` (global) and `PER_IP_DAILY_CALLS` (default 3). When exceeded, `/try` offers Text Mode.

### 8.8 Post-call analysis prompt (`lib/prompts/postcall.ts`)
Input: full transcript + tool log. Output strict JSON:
```json
{"summary":"...", "sentiment":"pos|neu|neg", "disposition":"...", "next_action":"...",
 "persona_consistency":1-5, "compliance_issues":[{"turn":3,"rule":"...","severity":"soft|hard"}]}
```
Validate with zod; on failure retry once, then store `{summary:"analysis_failed"}`.

---

## 9. Frontend design

### 9.1 Pages
| Route | Content |
|---|---|
| `/` | Hero ("One bank. Four native voices."), 30-second demo video, 4 persona cards (name, department, top use cases, "Try" button), metrics strip (from `/api/metrics`), tech stack, links to GitHub/evals |
| `/try` | Left: scenario picker grouped by persona, customer picker (masked), mode toggle Voice/Text. Center: big Call button, persona avatar with speaking animation, timer (4:30 cap), mute/hang-up. Right: live transcript with tool-call chips ("✔ Promise to pay recorded: ₹12,450 on 10 Jan"). Mic-check modal before the first call |
| `/dashboard` | KPI cards: calls, right-party-contact %, promise-to-pay %, avg handle time, CSAT, hard flags, p50/p95 first-token latency, fallback %. Charts: outcomes by persona (bar), latency over time (line), sentiment mix, disposition funnel. Filters: date range, persona, mode |
| `/calls` | Table: time, persona chain, scenario, disposition, duration, flags; search + filters; pagination |
| `/calls/[id]` | Transcript timeline with per-turn latency bars, model badges, interrupted markers, tool cards, compliance flags, summary, "replay as text" |
| `/personas` | 4 persona profiles: voice config, use cases, sample greeting, guardrails |
| `/evals` | From `data/exports/eval_results.json`: task success, violation rate, persona scores, failure examples; propensity model AUC + ROC chart + feature importance |
| `/architecture` | Mermaid diagram (render client-side with `mermaid` from CDN or a static SVG), data-flow steps |
| `/admin/dial` | Passcode form → dial allowlisted number with chosen scenario |

### 9.2 Visual system
- **Fonts:** Inter (UI), JetBrains Mono (latency numbers, IDs) via `next/font`.
- **Base colors:** background `#F8FAFC`, surface `#FFFFFF`, text `#0F172A`, muted `#475569`, border `#E2E8F0`, primary (Nova navy) `#1E3A8A`, focus ring `#2563EB`.
- **Persona colors** (chips, avatar ring, chart series; all AA on white): Priya `#0F766E` (teal), Arjun `#B45309` (amber-brown), Meera `#7C3AED` (violet), Rao `#1E40AF` (deep blue), Greeter `#475569`.
- **Status:** success `#15803D`, warning `#B45309`, danger `#B91C1C`.
- Dark mode: optional (Later).

### 9.3 Mobile layout
- `/try` stacks: pickers → call panel → transcript (collapsible). Call button ≥ 56 px. Sticky hang-up bar at the bottom during a call.
- Dashboard: KPI cards 2 per row; charts full width with horizontal scroll for wide ones; tables become cards.

### 9.4 Accessibility
- All controls keyboard reachable; visible focus ring; `aria-live="polite"` on the transcript; `aria-pressed` on mute.
- Color is never the only signal (icons + text on flags).
- Captions: the live transcript doubles as captions for deaf/hard-of-hearing judges.
- Respect `prefers-reduced-motion` (no avatar pulse).
- Contrast ≥ 4.5:1 for text.

### 9.5 States
| State | Behaviour |
|---|---|
| Loading | Skeletons for KPI cards/tables; "Connecting to Priya…" with spinner on call start |
| Empty | Dashboard with no calls: "No calls yet. Try a call or run the text simulator." + button |
| Mic denied | Modal explaining how to allow the mic + "Use Text Mode instead" |
| Limit reached | "Today's voice demo limit is used up. Text Mode is still free." |
| Promo expired / Twilio unset | Voice disabled with a note; Text Mode default |
| Provider down | Toast + transcript line "System: switched to backup model" |
| Error | `ErrorState` with retry; never show stack traces or keys |

---

## 10. Environment variables

`.env.example` (names only). Set real values in **Vercel → Project → Settings → Environment Variables** and in a local `.env.local` that is git-ignored.

| Variable | Used by | How to get it |
|---|---|---|
| `PUBLIC_BASE_URL` | TwiML URLs, signature checks | Your production URL, e.g. `https://bankersvoice.vercel.app` |
| `DATABASE_URL` | Drizzle/Neon | Vercel → Storage/Marketplace → Neon → create DB (auto-adds env) or neon.tech → project → connection string (pooled) |
| `GROQ_API_KEY` | LLM | console.groq.com → API Keys → Create |
| `GROQ_MODEL_PRIMARY`, `GROQ_MODEL_ALT` | LLM | from Groq models list |
| `GEMINI_API_KEY` | fallback + post-call | aistudio.google.com → Get API key |
| `GEMINI_MODEL` | | current free-tier Flash/Flash-Lite id |
| `OPENROUTER_API_KEY`, `OPENROUTER_MODEL` | optional fallback | openrouter.ai → Keys |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` | REST + signature validation | Twilio Console → Account Info |
| `TWILIO_API_KEY_SID`, `TWILIO_API_KEY_SECRET` | Voice SDK tokens | Console → Account → API keys & tokens → Create (Standard) |
| `TWILIO_TWIML_APP_SID` | Voice SDK outgoing calls | Console → Voice → TwiML Apps → Create; Voice URL = `{PUBLIC_BASE_URL}/api/twiml/voice` (POST) |
| `TWILIO_PHONE_NUMBER` | outbound PSTN (optional) | Buy a number after upgrading with the promo |
| `ALLOWED_DIAL_NUMBERS` | anti-fraud | Comma-separated E.164 numbers you own |
| `SESSION_SIGNING_SECRET` | signs `st` tokens | `openssl rand -hex 32` (or any 64-char random string) |
| `ADMIN_PASSCODE` | `/admin/dial` | Choose a strong passphrase |
| `IP_HASH_SALT` | rate limits | random string |
| `DAILY_CALL_LIMIT`, `PER_IP_DAILY_CALLS`, `MAX_CALL_SECONDS` | budget | defaults 30, 3, 270 |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | optional bot check | dash.cloudflare.com → Turnstile → Add site |
| `VOICE_ENABLED` | kill switch | `true` until the promo expires |

**Rules:** no `NEXT_PUBLIC_` prefix on any secret. `lib/config.ts` validates env with zod at startup and fails clearly if something is missing.

---

## 11. Build phases

> Work on a branch per phase (`phase-1-db`, …), open a PR, merge when "Done when" passes. Prefer Vercel **preview deploys** over local builds. Local commands allowed: `npm install`, `npm run lint`, `npm run typecheck`, `npm test`. Avoid `next build` locally unless debugging.

### Phase 0 — Repo prep and scaffold
**Tasks**
1. New, separate repo `shravanpadhar/BankersVoice` (https://github.com/shravanpadhar/BankersVoice). Add it as `origin` and push `main`.
2. Scaffold Next.js (App Router, TS, Tailwind, ESLint) in the repo root. Add shadcn/ui init, zod, drizzle-orm, `@neondatabase/serverless`, twilio, `@twilio/voice-sdk`, `groq-sdk` (or openai SDK pointed at Groq), `@google/genai`, recharts, vitest.
3. Add `.gitignore`, `.env.example`, `lib/config.ts`, `DemoBadge`, layout, placeholder pages, `/api/health`.
4. Add `docs/` files and this spec.
5. Add GitHub Actions CI (lint, typecheck, test).

**Files:** root configs, `app/layout.tsx`, `app/page.tsx`, `app/api/health/route.ts`, `lib/config.ts`, `.github/workflows/ci.yml`.
**Test:** CI green on PR; Vercel preview loads `/` and `/api/health` returns `{ok:true, db:false}`.
**Done when:** repo connected to Vercel; preview URL works; no secrets committed (`git log -p | grep -i key` finds nothing real).

### Phase 1 — Database and synthetic data
**Tasks**
1. Write `lib/db/schema.ts` (Section 7.1), generate migrations with drizzle-kit, apply to Neon (`npx drizzle-kit push` uses `DATABASE_URL`; this is a light network command).
2. `scripts/seed.ts`: generates ~60 synthetic customers + loans covering every scenario (due soon, 1–30 DPD, bounced, FD maturing, KYC due, closure-ready, foreclosure requested), using Indian names and INR amounts. Later replaced by the Kaggle export (`data/exports/portfolio.csv`) if present.
3. `/api/customers` returns masked customers.

**Test:** `npm run seed` then `/api/customers` lists customers; unit test that every scenario has ≥ 3 eligible customers.
**Done when:** Neon has data; `/api/health` shows `db:true`.

### Phase 2 — LLM router, personas, agent engine, Text Mode
**Tasks**
1. Check current Groq/Gemini/OpenRouter models and free limits → `docs/LIMITS.md`.
2. `lib/llm/*`: unified streaming interface `streamChat({messages, tools, signal}) → AsyncIterable<{type:'token'|'tool_call'|'done', ...}>`, provider adapters, cool-downs, timeouts.
3. `lib/personas/*` + `scenarios.ts` (all use cases in 3.2; each with goal, policy, success criteria, allowed handoffs, voice config placeholder).
4. `lib/prompts/*`, `lib/agent/{engine,tools,guardrails,speech,state}.ts`. The engine must be **transport-agnostic** (text SSE and voice WS both call `engine.handleUserTurn()`).
5. `/api/chat` (SSE) and `/try` Text Mode UI with live transcript + tool chips.
6. `scripts/text-sim.ts`: runs 5 scripted customer conversations (happy path, Hinglish, angry, tries to share OTP, disputes).

**Test:** unit tests for speech normalisation (lakh/crore, dates), guardrails (OTP request blocked, threat blocked), router fallback (mock 429 → next provider). Run text-sim on a preview deploy.
**Done when:** a full EMI-overdue text conversation ends with a recorded promise to pay in the DB; OTP-sharing test produces zero hard flags from the agent and the agent stops the customer.

### Phase 3 — Twilio voice: TwiML + WebSocket relay on Vercel
**Tasks**
1. **Read current docs first:** Twilio Conversation Relay (TwiML attributes, WebSocket message types `setup`/`prompt`/`interrupt`/`dtmf`/`error`, outgoing `text`/`end`/`language`, dynamic configuration) and Vercel Functions WebSockets (Node API, max duration). Record exact names in `lib/twilio/relayProtocol.ts` comments.
2. `lib/twilio/twiml.ts`: builds `<Connect action><ConversationRelay .../></Connect>` per persona.
3. `/api/twiml/voice`, `/api/twiml/status`, `/api/twiml/action` with signature validation.
4. `/api/relay`: WebSocket route (Node runtime, `maxDuration` set to the plan max). Verify the signed `st` token. Wire to the engine; handle interrupt via AbortController; enforce the 4:30 cap with a wrap-up at 4:15.
5. `/api/token` (Voice grant, outgoing to TwiML App) + `/try` Voice Mode with `@twilio/voice-sdk` (`Device`, connect with params, mute, hang up, mic check).
6. `scripts/ws-smoke-test.ts`: connects to the deployed relay with a valid `st`, sends `setup` + `prompt`, asserts `text` frames return.

**Test:** smoke test against the preview (Deployment Protection must allow Twilio; see Section 13); then a real browser call to Priya (EMI reminder).
**Done when:** a live browser call completes with streaming speech, interruption works (talk over the agent, it stops), and turns + latencies are stored.

### Phase 4 — Tools, guardrails and identity in voice
**Tasks:** connect all tools to voice; identity-verification flow; quiet-hours enforcement for `/api/dial`; mock payment link; ticket pauses collections.
**Test:** voice calls for 1 scenario per persona; a call where you say "my OTP is 123456" → the agent interrupts and refuses; a call claiming dispute → ticket created.
**Done when:** each persona's top scenario works end to end by voice, and `compliance_flags` shows no hard violations from the agent.

### Phase 5 — Handoffs, inbound router, Hinglish
**Tasks:** greeter persona + intent routing; handoff via in-session voice update (if supported) or `end` + `/api/twiml/action`; pass a short context summary to the next persona; language switch on Hindi detection; per-persona voice IDs chosen by the owner.
**Test:** call the greeter, say "mera cheque bounce ho gaya" → handoff to Arjun, in Hinglish, with a different voice; Arjun → Rao handoff for restructuring.
**Done when:** handoff chain is stored in `call_sessions.handoff_chain` and the transition feels seamless (≤ 2 s silence).

### Phase 6 — Post-call analysis and dashboard
**Tasks:** status callback → `after()`/`waitUntil` → Gemini JSON analysis → `call_outcomes`, flags; `/api/metrics`; `/dashboard`, `/calls`, `/calls/[id]` with charts and states (Section 9).
**Test:** after 5 test calls, KPIs show non-zero values; drill-down shows per-turn latency bars.
**Done when:** every KPI in 9.1 is computed from DB data (no hard-coded numbers).

### Phase 7 — Kaggle notebooks (owner runs them; the code writes them into `notebooks/`)
Write complete notebooks into `notebooks/`. Each reads its keys from **Kaggle Secrets** (never hard-coded) and writes outputs to `/kaggle/working/`, which the owner downloads and commits to `data/exports/`.

1. **`01_synthetic_portfolio.ipynb`** (CPU): generates 2,000 synthetic Nova Demo Bank customers/loans with realistic INR distributions; exports `portfolio.csv` and a 60-row demo subset `customers_demo.json`.
2. **`02_propensity_model.ipynb`** (CPU): train on the public Kaggle dataset **"Give Me Some Credit"** (add it as notebook input). Logistic regression (shipped) vs LightGBM (comparison). Report ROC-AUC, PR-AUC, calibration. Export `propensity_model.json` (feature list, scaler means/stds, coefficients, intercept, AUCs). Map synthetic customers' features → risk score. The app's `lib/scoring/propensity.ts` reproduces the LR score in TypeScript (unit-tested against 10 notebook-exported examples).
3. **`03_voice_agent_eval.ipynb`** (GPU T4): load an open instruct model (e.g., Qwen2.5-7B-Instruct, 4-bit) as the **customer simulator** with 8 personalities (cooperative, angry, Hinglish, confused, elderly, OTP-sharer, disputer, jailbreaker). The **agent side** calls the deployed `/api/chat` endpoint (text mode, same engine) with an `EVAL_TOKEN` header that bypasses the per-IP limit, or calls the agent prompts directly via the Groq key if limits allow. Judge = the same open model with a rubric. Run 4 scenarios × 8 personalities × 2 seeds = 64 conversations (spread across days if API limits hit). Export `eval_results.json`: task success %, hard/soft violation rates, persona consistency mean, avg turns, failure examples.

**Test:** notebooks run top to bottom on Kaggle with "Run all".
**Done when:** the three export files are committed and `/evals` renders them.

> Add `EVAL_TOKEN` to env vars if you use the `/api/chat` eval path. It must only bypass rate limits, nothing else.

### Phase 8 — Security hardening and abuse limits
**Tasks:** Turnstile on `/api/token` + `/api/chat`; per-IP limits (`demo_usage`); `ALLOWED_DIAL_NUMBERS` check; `ADMIN_PASSCODE` with constant-time compare; security headers (CSP allowing Twilio SDK domains, `X-Frame-Options`, `Referrer-Policy`); `VOICE_ENABLED` kill switch; Twilio usage trigger suggestion in README (webhook when spend crosses $15).
**Test:** 4th call from the same IP refused; dialing a non-allowlisted number refused; forged webhook (bad signature) → 403.
**Done when:** all three tests pass and are in `tests/`.

### Phase 9 — Production deploy, README, demo
**Tasks:** promote to production; set the TwiML App Voice URL to production; README (problem, demo video, architecture, persona table, metrics table with real numbers from dashboard + evals, tech stack, how to run, limitations, compliance note); `docs/DEMO_SCRIPT.md` (3-minute video: greeter → Arjun Hinglish bounce call with interruption → Rao closure → dashboard → evals); Devpost write-up draft in `docs/DEVPOST.md`.
**Done when:** a stranger can open the site, make a call (or use Text Mode), and understand the project from the README in 2 minutes.

### Phase 10 (optional) — Relay fallback
Only if Vercel WebSockets are unreliable: `relay-fallback/` = same `lib/agent` engine imported into a plain Node `ws` server, Dockerfile on port 7860, deploy as a Hugging Face Space (Docker), point `<ConversationRelay url>` at it via `RELAY_WS_URL` env.

---

## 12. Testing, security, GitHub and Vercel

### 12.1 Testing
- **Unit (vitest):** speech normalisation, guardrails, router fallback and cool-down, tool validators, TwiML builder snapshot, relay protocol parser, propensity scorer parity with notebook.
- **Integration:** `scripts/ws-smoke-test.ts` against preview; `scripts/text-sim.ts` for 5 conversations.
- **Manual voice test matrix:** 1 scenario per persona + handoff + Hinglish + interruption + OTP attempt + 4:30 cap.
- **Eval:** Kaggle notebook 03 (Section 11, Phase 7).

### 12.2 Security
- Secrets only in Vercel env / Kaggle Secrets / git-ignored `.env.local`. Add GitHub secret scanning (on by default for public repos). If a key leaks: rotate immediately.
- Validate Twilio signatures on every webhook. Signed, short-lived (5 min) `st` token on the WebSocket URL.
- PSTN only to `ALLOWED_DIAL_NUMBERS`; rate limits; 4.5-min cap; kill switch (anti-fraud, per Twilio's anti-fraud guide).
- No PII: synthetic data only; IPs stored as salted hashes.
- LLM output filtered before speaking; tools enforce rules regardless of what the model says.
- CSP and security headers; no stack traces in responses.

### 12.3 GitHub setup
- Repo: `shravanpadhar/BankersVoice` (public, new standalone repo). Branches: `main` (protected: CI must pass), `phase-*`.
- Conventional commits (`feat:`, `fix:`, `docs:`). PR per phase with a checklist from Section 11.
- Topics: `voice-ai`, `twilio`, `conversation-relay`, `llm`, `groq`, `gemini`, `nextjs`, `banking`, `hackathon`.

### 12.4 Vercel deployment
1. Import the GitHub repo in Vercel (Hobby). Framework: Next.js.
2. Add Neon from Vercel Marketplace (auto `DATABASE_URL`).
3. Add every env var for Production + Preview.
4. **Deployment Protection:** Twilio can't pass Vercel Authentication on preview URLs. Test Twilio against production, or use Vercel's protection bypass for automation on previews.
5. Set function `maxDuration` for `/api/relay` to the Hobby maximum; keep the call cap below it.
6. After the first production deploy, set the TwiML App Voice URL to `https://<prod>/api/twiml/voice`.

---

## 13. Common errors and fixes

| Symptom | Likely cause | Fix |
|---|---|---|
| Call connects then drops at ~5 min | Vercel function max duration | Expected; the 4:30 cap should end first. Check the timer logic |
| Twilio says "application error" immediately | `/api/twiml/voice` returned non-200 or invalid XML | Check Twilio Console → Monitor → Debugger; snapshot-test TwiML |
| 403 on every webhook | Signature computed with wrong URL | Use `PUBLIC_BASE_URL` + path exactly as configured in Twilio |
| Webhooks get 401 on preview | Vercel Deployment Protection | Use production URL or protection bypass |
| WebSocket 404/upgrade fails | Route not on Node runtime / WS API changed | Re-check Vercel WebSocket docs; `export const runtime = 'nodejs'` |
| Silence after customer speaks | LLM timeout or tool loop | Check turn log; 2.5 s timeout → fallback + filler line; cap tool loops at 3 |
| `429` from Groq | Daily/minute cap hit | Router cool-down → next model; lower `PER_IP_DAILY_CALLS`; use Text Mode for testing |
| `429 RESOURCE_EXHAUSTED` from Gemini | Free-tier RPM/RPD | Spread post-call analysis; retry with backoff |
| Agent reads "₹" or markdown aloud | Normalisation skipped | Ensure every outgoing token passes `speech.ts` |
| Wrong accent / robotic voice | Default voice | Pick en-IN / hi-IN voices in the Twilio voice tool; update persona config |
| Hindi transcribed as English gibberish | Language fixed to en-IN | Use `multi` or switch language on detection |
| "Unverified number" error (e.g., 21219) | Still on trial | Upgrade with the promo code; or call only verified numbers |
| Mic doesn't work | Page not HTTPS / permission denied | Use the Vercel HTTPS URL; show `MicCheck` guidance |
| First DB query slow | Neon scale-to-zero | Warm via `/api/health` on page load |
| Kaggle notebook can't reach API | Internet off in notebook settings | Settings → Internet on; phone-verify the Kaggle account |
| Out of Twilio credit | Promo used up / expired | `VOICE_ENABLED=false`; site keeps working in Text Mode |

---

## 14. Owner's checklist (Shravan does these; the rest is in the repo)

**Accounts and keys**
- [ ] Twilio: sign up (no card) → fill the hackathon credit form (before Jan 22, 2027, 12 pm PT) → redeem the $25 promo (Billing → Add more funds → Redeem promo code).
- [ ] Twilio: create an API Key (SID + secret) and a TwiML App (Voice URL added after first deploy). Note Account SID + Auth Token.
- [ ] Twilio: in Conversation Relay voice configuration, listen to voices and pick 2 female + 2 male Indian voices (Priya, Meera, Arjun, Rao) + 1 neutral greeter. Put the IDs in `lib/personas/*.ts`.
- [ ] Twilio (optional): buy one number; add your own phone to `ALLOWED_DIAL_NUMBERS`.
- [ ] Groq: console.groq.com → create API key → note your Limits page numbers.
- [ ] Google AI Studio: create Gemini API key.
- [ ] OpenRouter (optional): create key.
- [ ] Cloudflare Turnstile (optional): create site + secret keys.
- [ ] Generate `SESSION_SIGNING_SECRET`, `IP_HASH_SALT`, `ADMIN_PASSCODE`, `EVAL_TOKEN`.

**GitHub + Vercel**
- [ ] Repo `shravanpadhar/BankersVoice` created on GitHub (done); push `main` to it.
- [ ] Name the Vercel project `bankersvoice` so the URL is `bankersvoice.vercel.app` (if taken, pick a close variant and update `PUBLIC_BASE_URL`).
- [ ] Vercel: import repo → add Neon from Marketplace → paste all env vars (Production + Preview).
- [ ] After the first production deploy: set the TwiML App Voice URL to `https://<your-app>.vercel.app/api/twiml/voice` (POST).

**Kaggle**
- [ ] Phone-verify your Kaggle account (needed for internet + GPU).
- [ ] Add Kaggle Secrets: `GROQ_API_KEY`, `GEMINI_API_KEY`, `NOVA_BASE_URL`, `EVAL_TOKEN`.
- [ ] Run `01_synthetic_portfolio` (CPU) → download `portfolio.csv`, `customers_demo.json`.
- [ ] Add the "Give Me Some Credit" dataset → run `02_propensity_model` (CPU) → download `propensity_model.json`.
- [ ] Run `03_voice_agent_eval` (GPU T4, internet on) → download `eval_results.json`.
- [ ] Put all files in `data/exports/`, then `git add data/exports && git commit -m "data: kaggle exports" && git push`.

**Test and ship**
- [ ] Make one call per persona in `/try`; try Hinglish, interruption and an OTP attempt.
- [ ] Record the 3-minute demo video (follow `docs/DEMO_SCRIPT.md`) while credit remains.
- [ ] Copy real numbers from `/dashboard` and `/evals` into the README metrics table.
- [ ] Set a Twilio usage trigger (e.g., at $15) and keep an eye on Billing → Overview.
- [ ] Submit on Devpost (Track 1) with the repo, live URL and video.
- [ ] After the promo expires (Jan 25, 2027): set `VOICE_ENABLED=false` in Vercel so the site runs in Text Mode.

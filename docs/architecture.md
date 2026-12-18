# Architecture

The diagram source lives in `lib/architecture.ts` (rendered on `/architecture`). Copy:

```mermaid
flowchart LR
  subgraph Client
    B["Browser /try (Twilio Voice JS SDK)"]
    D["Dashboard /dashboard /calls"]
    P["Phone - allowlisted numbers only"]
  end
  subgraph Twilio
    TV["Twilio Voice"]
    CR["Conversation Relay: STT + TTS + interruptions"]
  end
  subgraph Vercel["Vercel - Next.js app"]
    TOK["/api/token"]
    TW["/api/twiml/voice"]
    ACT["/api/twiml/action (handoff)"]
    ST["/api/twiml/status"]
    WS["/api/relay WebSocket (agent engine)"]
    CHAT["/api/chat text mode SSE"]
    API["/api/calls /api/metrics /api/customers"]
    DIAL["/api/dial admin"]
  end
  subgraph AI["LLM providers - free tiers"]
    G1["Groq primary"]
    G2["Gemini fallback"]
    G3["OpenRouter free"]
  end
  DB[("Neon Postgres")]
  K["Kaggle notebooks (offline)"] -->|commit JSON/CSV| REPO[("GitHub data/exports")]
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

## Key design choices
- **One engine, two transports.** `AgentSession.handleUserTurn()` (`lib/agent/engine.ts`) is used by the voice WebSocket (`lib/twilio/relayHandler.ts`) and the text SSE route (`app/api/chat/route.ts`). Evals through Text Mode therefore test the voice agent's logic.
- **Guardrails outside the model.** Tools refuse unsafe actions; every streamed chunk is filtered before it reaches TTS.
- **Stateless functions.** Session state (verification attempts, pending handoff, promises) lives in `call_sessions.state`, so any instance can resume a call.
- **Handoff = new ConversationRelay session on the same call.** The engine sends `end` with `handoffData`; `/api/twiml/action` returns TwiML with the next persona's voice and a greeting.
- **Store abstraction.** Postgres in production; an in-memory store when `DATABASE_URL` is unset (local dev, tests).

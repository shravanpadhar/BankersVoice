export const ARCHITECTURE_MERMAID = `flowchart LR
  subgraph Client
    B["Browser /try<br/>Twilio Voice JS SDK"]
    D["Dashboard /dashboard /calls"]
    P["Phone - allowlisted numbers only"]
  end
  subgraph Twilio
    TV["Twilio Voice"]
    CR["Conversation Relay<br/>STT + TTS + interruptions"]
  end
  subgraph Vercel["Vercel - Next.js app"]
    TOK["/api/token"]
    TW["/api/twiml/voice<br/>ConversationRelay TwiML"]
    ACT["/api/twiml/action<br/>handoff + reconnect"]
    ST["/api/twiml/status"]
    WS["/api/relay WebSocket<br/>Agent Engine"]
    CHAT["/api/chat text mode SSE"]
    API["/api/calls /api/metrics<br/>/api/customers"]
    DIAL["/api/dial admin"]
  end
  subgraph AI["LLM providers - free tiers"]
    G1["Groq primary"]
    G2["Gemini fallback"]
    G3["OpenRouter free"]
  end
  DB[("Neon Postgres")]
  K["Kaggle notebooks<br/>offline only"] -->|commit JSON/CSV| REPO[("GitHub repo<br/>data/exports")]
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
  D --> API --> DB`;

export const DATA_FLOW = [
  "Judge opens /try, picks a scenario and a synthetic customer, passes Turnstile.",
  "Browser calls POST /api/token → Twilio Access Token (Voice grant, 10-min TTL) + signed 5-min session token.",
  "device.connect({ params: { sessionToken } }) → Twilio hits POST /api/twiml/voice (signature validated).",
  "Server returns <Connect action><ConversationRelay url=wss://…/api/relay?st=… voice=… welcomeGreeting=…/>. The greeting (with AI disclosure) plays instantly.",
  "Conversation Relay opens the WebSocket and sends setup; the engine loads session, persona and customer.",
  "Each prompt: pre-checks (secret sharing, language) → system prompt + history → streamed LLM with tools via the router → tools run server-side with guardrails → every chunk is filtered and normalised (₹1,25,000 → one lakh twenty-five thousand rupees) → text frames back to Twilio.",
  "interrupt → abort the LLM stream, keep only what the caller heard in context.",
  "Handoff → engine sends end with handoffData → /api/twiml/action returns new ConversationRelay TwiML with the next persona's voice and a context summary.",
  "At 4:15 the engine wraps up; at 4:30 it sends end (Vercel's function limit is 5 min).",
  "Status callback → after() runs Gemini post-call analysis → call_outcomes + compliance_flags → dashboard.",
];

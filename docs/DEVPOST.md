# BankersVoice — Devpost draft (Track 1: Voice AI Agent)

## Inspiration
Indian banks and NBFCs make millions of routine calls — EMI reminders, bounce follow-ups, surveys, closure confirmations. Human callers are costly and hard to audit; IVR bots can't handle interruptions, Hinglish or upset customers.

## What it does
A voice-AI call desk for the fictional **Nova Demo Bank** with four department personas, each with its own Indian voice and job:
**Priya** (reminders & service), **Arjun** (collections & risk — firm but respectful), **Meera** (feedback & engagement) and **Mr. Rao** (escalation & closure, speaking for the branch manager's office). A helpline greeter routes inbound callers and hands off mid-call — the voice changes on the same call.
Judges can call from the browser; every call lands on an analyst dashboard with promise-to-pay rate, sentiment, compliance flags and per-turn latency.

## How we built it
Twilio Voice JS SDK + **ConversationRelay** (STT/TTS/barge-in) → a WebSocket on Vercel → a transport-agnostic agent engine with tool calling (verify identity, account summary, promise to pay, callback, mock payment link, survey, ticket, handoff, end call) → a Groq-first LLM router with Gemini and OpenRouter fallbacks and 429 cool-downs. Indian speech normalisation (lakh/crore, ordinal dates, digit-by-digit account refs). Neon Postgres + Drizzle. Kaggle notebooks for a propensity-to-pay model and a 64-conversation simulated evaluation with an LLM judge.

## Challenges
Keeping first-token latency low on free tiers; ending a call only after the goodbye is spoken; handing off between voices without dead air; making guardrails hold even when the model misbehaves (they live in code, not just the prompt).

## Accomplishments
_Fill in from README metrics: p50 first token, task success, 0 hard violations, AUC._

## What's next
Consent-gated voice clone for the manager's office, Marathi/Tamil, SMS payment links, memory across calls, quiet-hours-aware campaign scheduler.

## Built with
nextjs, typescript, vercel, twilio, conversationrelay, groq, gemini, openrouter, neon, postgres, drizzle, recharts, tailwindcss, kaggle, python, scikit-learn, lightgbm, transformers

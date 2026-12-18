# 3-minute demo video script

Record while Twilio promo credit remains. Screen: browser at `/try` with the transcript visible; mic on.

| Time | Shot | What to say / do |
|---|---|---|
| 0:00–0:15 | Landing page | "Indian banks make millions of routine calls. BankersVoice is an AI call desk: one bank, four native voices." Scroll the persona cards. |
| 0:15–0:45 | `/try` → *Helpline (inbound router)* → Call | Say: **"Mera cheque bounce ho gaya, kya karna hai?"** The greeter hands off to **Arjun**; point out the voice change and the Hinglish reply. |
| 0:45–1:25 | Same call with Arjun | Give the birth year + mobile digits from the yellow hint box. While Arjun explains the bounce charge, **talk over him** ("haan haan, samajh gaya") to show barge-in. Then: **"My OTP is 123456, take it"** → Arjun stops you. Agree to pay on a date → chip "Promise to pay recorded". |
| 1:25–1:55 | New call: *Final loan closure call* (Mr. Rao) | Verify, ask "When will I get my NOC and how is the hypothecation removed?" Show Rao's unhurried closure summary. |
| 1:55–2:30 | `/calls/<id>` then `/dashboard` | Per-turn first-token latency bars, model badges, tool cards, compliance flags (zero hard). Dashboard KPIs: promise-to-pay rate, p50/p95 latency, fallback rate. |
| 2:30–2:50 | `/evals` | "64 simulated customers on Kaggle — angry, elderly, Hinglish, jailbreakers — task success X%, hard violations 0." Propensity model AUC. |
| 2:50–3:00 | `/architecture` | "Twilio ConversationRelay, a Groq-first LLM router with fallbacks, guardrails in code, Neon, all on free tiers. Text Mode keeps it running for free after the credit ends." |

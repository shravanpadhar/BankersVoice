# Free limits and platform facts (checked 2026-12-18)

Free tiers change often. Re-check each page before Phase 2/3 go-live and update this file with the date.

## Verified from official docs during the build

| Platform | Finding | Source |
|---|---|---|
| Vercel WebSockets | Supported on all plans; requires **Fluid compute** (default for projects created after 2025-04-23). In Next.js use `upgradeWebSocket()` from **`@vercel/functions` ≥ 3.10** inside a `GET` route handler (the spec's old name `experimental_upgradeWebSocket` is outdated). Connection closes when the function hits its max duration. `next dev` can't upgrade; use `vercel dev`. | vercel.com/docs/functions/websockets (updated 2026-12-16) |
| Twilio ConversationRelay WS | Incoming: `setup`, `prompt` (`voicePrompt`, `lang`, `last`), `interrupt` (`utteranceUntilInterrupt`, `durationUntilInterruptMs`), `dtmf`, `info`, `error`. Outgoing: `text` (`token`, `last`, `lang?`, `interruptible?`, `preemptible?`), `play`, `sendDigits`, `language` (`ttsLanguage`, `transcriptionLanguage`, `ttsProvider`, `voice`…), `config`, `hints`, `end` (`handoffData` string). 10 malformed messages in a row → socket closed (1007). Voice can change mid-session via `language`/`config`. | twilio.com/docs/voice/conversationrelay/websocket-messages (modified 2026-11-18) |
| Twilio `<ConversationRelay>` TwiML | `url`, `welcomeGreeting`, `welcomeGreetingInterruptible`, `language`/`ttsLanguage`/`transcriptionLanguage`, `ttsProvider` (Google/Amazon/ElevenLabs, default ElevenLabs), `voice`, `transcriptionProvider` (Deepgram default), `speechModel`, `interruptible`, nested `<Language code ttsProvider voice …>` and `<Parameter>`. `action` belongs on `<Connect>` and receives `HandoffData`, `SessionStatus`, `SessionDuration`. | twilio.com/docs/voice/twiml/connect/conversationrelay (modified 2026-12-04) |

## To verify with your own accounts (needs the owner's logins)

| Provider | What to check | Where | Value found (fill in) |
|---|---|---|---|
| Vercel Hobby | Max function duration with Fluid compute (relay uses `maxDuration = 300`; call cap 270 s) | vercel.com/docs/functions/limitations | |
| Twilio | Voice per-minute (browser/client + PSTN India) and ConversationRelay per-minute price; whether Google/ElevenLabs voices cost extra | twilio.com/en-us/voice/pricing | |
| Groq | Per-model RPM / RPD / TPM on the free tier; that `openai/gpt-oss-20b` and `openai/gpt-oss-120b` still exist and support tools + streaming | console.groq.com/settings/limits, `GET https://api.groq.com/openai/v1/models` | |
| Gemini | Free-tier RPM/RPD for the Flash-Lite and Flash models; current model ids (defaults: `gemini-2.5-flash-lite`, `gemini-2.5-flash`) | ai.google.dev/gemini-api/docs/rate-limits | |
| OpenRouter | Daily cap for `:free` models; whether the chosen model supports tools | openrouter.ai/models?q=free | |
| Neon | Free storage / compute hours; scale-to-zero delay | neon.tech/pricing | |
| Kaggle | Weekly GPU hours | kaggle.com/settings | |

Model ids are env-configurable (`GROQ_MODEL_PRIMARY`, `GROQ_MODEL_ALT`, `GEMINI_MODEL`, `GEMINI_ANALYSIS_MODEL`, `OPENROUTER_MODEL`), so a model change needs no code change.

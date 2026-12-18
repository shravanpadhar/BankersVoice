# Relay fallback (optional, Phase 10)

Only needed if Vercel WebSockets are unreliable. Runs the same `lib/agent` engine in a plain `ws`
server on port 7860.

1. Create a Hugging Face Space → SDK **Docker** → CPU basic (free).
2. Push this repo to the Space with `relay-fallback/Dockerfile` copied to the Space root as `Dockerfile`.
3. Space → Settings → Secrets: `DATABASE_URL`, `GROQ_API_KEY`, `GEMINI_API_KEY`, `OPENROUTER_API_KEY` (optional),
   `SESSION_SIGNING_SECRET` (same as Vercel), `TWILIO_AUTH_TOKEN`, `PUBLIC_BASE_URL`, `MAX_CALL_SECONDS`,
   `RELAY_WS_URL=wss://<user>-<space>.hf.space/relay`.
4. In Vercel set `RELAY_WS_URL` to the same value and redeploy. TwiML now points ConversationRelay at the Space.

Free Spaces sleep when idle: open `https://<space>.hf.space/health` before a demo to wake it.

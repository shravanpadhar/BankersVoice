# Setup guide (owner steps)

Do these in order. Every step ends with a **Check** — don't move on until it passes.
Never paste a key into chat, code or a commit. Keys go only in Vercel env vars, a git-ignored `.env.local`, or Kaggle Secrets.

Order that works: **1 Keys → (Vercel import) → 3 Database → 4 Twilio → 5 Voices → 6 Kaggle**.
Step 2 (Vercel) sits in the middle because Twilio and Kaggle need a live URL.

---

## 1. Keys

Keep a private note (password manager) with each value as you create it.

### 1a. Groq — powers live replies (required)
1. Go to https://console.groq.com → sign in → **API Keys** → **Create API Key** → name it `bankersvoice`.
2. Copy it once (it is shown only once) → this is `GROQ_API_KEY`.
3. Open **Models** and confirm `openai/gpt-oss-20b` and `openai/gpt-oss-120b` are listed. If a name changed, put the new one in `GROQ_MODEL_PRIMARY` / `GROQ_MODEL_ALT`.
4. Open **Settings → Limits** and note your requests/tokens per minute and per day. Write them into `docs/LIMITS.md`.

**Check:** Groq **Playground** → pick `openai/gpt-oss-20b` → send "hi" → you get a reply.

### 1b. Gemini — fallback + post-call analysis (required for the dashboard)
1. Go to https://aistudio.google.com → **Get API key** → **Create API key** → `GEMINI_API_KEY`.
2. In AI Studio's model list, confirm `gemini-2.5-flash-lite` and `gemini-2.5-flash` exist. If not, set `GEMINI_MODEL` / `GEMINI_ANALYSIS_MODEL` to the current Flash-Lite / Flash names.

**Check:** in AI Studio, chat with the model once and get a reply.

### 1c. OpenRouter — last fallback (optional but recommended)
1. https://openrouter.ai → **Keys** → **Create Key** → `OPENROUTER_API_KEY`.
2. In **Models**, filter "free" and confirm a free instruct model that supports **tools** (default `meta-llama/llama-3.3-70b-instruct:free`). Put its id in `OPENROUTER_MODEL` if different.

### 1d. Twilio — voice
1. Sign up at https://www.twilio.com/try-twilio. Verify your own mobile number when asked.
2. **Get** the $25 hackathon promo code: register for the hackathon at https://twilio.devpost.com → open its **Resources** tab → fill in the Twilio promo code request form (closes **22 Jan 2027**) → the code arrives by email. Free trials do **not** include ConversationRelay, so voice will not work without it.
   **Redeem** it: first try **Billing → Redeem promo code**. If the Console only offers an upgrade, then on a trial account: click **Upgrade** at the top of the Console → in the funding step choose **promo code** → enter it → keep **Auto Recharge OFF** so you are never charged. Twilio asks for card details even with a promo code. On an upgraded account: **Billing → Add funds → Redeem promo code**.
3. **Accept the AI addendum (calls fail with error 95250 without it):**
   Console → **Voice → Settings → General → Privacy & Security** → tick **Predictive and Generative AI/ML Features Addendum** → **Save**.
4. Console home → **Account Info**: copy **Account SID** → `TWILIO_ACCOUNT_SID`, **Auth Token** → `TWILIO_AUTH_TOKEN`.
5. **Account → API keys & tokens → Create API key** → type **Standard**, name `bankersvoice-browser` → copy **SID** → `TWILIO_API_KEY_SID` and **Secret** → `TWILIO_API_KEY_SECRET` (secret shown once).
6. Buy/claim a number (**Phone Numbers → Manage → Buy a number**, voice-capable) → `TWILIO_PHONE_NUMBER` in E.164, e.g. `+15551234567`. Only needed for the admin "call a real phone" feature; browser calls work without it.
   Twilio's India rules say calls *to* Indian mobiles must come *from* a non-Indian number, so pick a **US** number. Then enable India: **Voice → Settings → Geo permissions → India** ✓ → Save.
7. `ALLOWED_DIAL_NUMBERS` = comma-separated E.164 numbers the admin page may call, e.g. `+9198XXXXXXXX`. On a trial account these must also be **Verified Caller IDs** (Phone Numbers → Verified Caller IDs).
8. The **TwiML App** (`TWILIO_TWIML_APP_SID`) is created in step 4, after the first deploy.

### 1e. Cloudflare Turnstile — stops bots burning your credit (recommended)
1. https://dash.cloudflare.com → **Turnstile** → **Add widget** → name `bankersvoice`, hostname `<your-app>.vercel.app` (add `localhost` too) → mode **Managed**.
2. **Site key** → `NEXT_PUBLIC_TURNSTILE_SITE_KEY` (public by design), **Secret key** → `TURNSTILE_SECRET_KEY`.

### 1f. Your own secrets
Generate four long random strings. In PowerShell, run this once per secret:
```powershell
$b = New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); -join ($b | ForEach-Object { $_.ToString('x2') })
```
Use them for `SESSION_SIGNING_SECRET`, `IP_HASH_SALT`, `EVAL_TOKEN`, and pick a passphrase for `ADMIN_PASSCODE` (12+ characters).

### 1g. Limits and switches
| Variable | Value | Why |
|---|---|---|
| `DAILY_CALL_LIMIT` | `30` | Total voice calls per day across everyone |
| `PER_IP_DAILY_CALLS` | `3` | Per visitor |
| `MAX_CALL_SECONDS` | `270` | 4:30 cap; agent wraps up 15 s before |
| `VOICE_ENABLED` | `false` first, `true` after step 4 passes | Text Mode still works when off |

---

## 2. Vercel (needed before 3–6)
1. https://vercel.com/new → import `shravanpadhar/BankersVoice` → Framework: Next.js → **Deploy**.
2. Project → **Settings → Functions** → make sure **Fluid compute** is on (the voice WebSocket needs it).
3. **Storage → Create → Neon (Marketplace)** → region closest to India (e.g. Singapore) → connect to the project. This adds `DATABASE_URL`.
4. **Settings → Environment Variables** → add every value from step 1 (Production + Preview). Set `PUBLIC_BASE_URL` to `https://<your-app>.vercel.app` — **exact, no trailing slash**. Twilio signature checks fail if this differs by even one character.
5. **Deployments → ⋯ → Redeploy** (env vars only apply to new deploys).

**Check:** open `https://<your-app>.vercel.app/api/health` → `"ok":true`, `"db":true`, `"llm":{"groq":true,"gemini":true,...}`.

---

## 3. Database
1. In Vercel → **Storage → your Neon DB → .env.local tab** → copy `DATABASE_URL`.
2. In the project folder, create `.env.local` (it is git-ignored) containing that one line:
   ```
   DATABASE_URL=postgres://...
   ```
3. Create the tables:
   ```powershell
   npx drizzle-kit push
   ```
4. Load the 60 synthetic customers:
   ```powershell
   npm run seed
   ```
   If `data/exports/customers_demo.json` exists (from Kaggle notebook 01), seed uses it; otherwise it uses the built-in generator.
   Re-running is safe, but it only **adds** missing customers and never replaces existing ones. So if you want the notebook's customers, run notebook 01 (step 6, needs no deploy) **before** your first seed.

**Check:** `https://<your-app>.vercel.app/api/customers` lists customers, and `/try` → **Text** → pick *EMI overdue* → Start chat → Arjun answers. Finish the chat, then `/calls` shows it and, ~20 s later, its outcome and sentiment appear (that's Gemini analysis working).

---

## 4. Twilio wiring (after the first deploy)
1. Console → **Voice → TwiML → TwiML Apps → Create new TwiML App** → name `bankersvoice`.
   - **Voice Request URL:** `https://<your-app>.vercel.app/api/twiml/voice` — **HTTP POST**
   - **Voice Status Callback URL:** `https://<your-app>.vercel.app/api/twiml/status` — **HTTP POST**
   - Save → copy its **SID** (starts `AP`) → Vercel env `TWILIO_TWIML_APP_SID`.
2. Optional inbound helpline: **Phone Numbers → your number → Voice Configuration → A call comes in → TwiML App → bankersvoice**. Calling the number then reaches the greeter.
3. In Vercel set `VOICE_ENABLED=true` → **Redeploy**.

**Check (in order):**
- `/api/health` → `"voice":true`.
- `/try` → **Voice** → mic check → Start call. You hear the greeting within ~2 s, can interrupt mid-sentence, and the transcript fills live.
- Say "my OTP is 123456" → agent stops you and the OTP is not saved in the transcript.
- `/admin/dial` with your passcode → call your verified mobile → it rings and Priya speaks.
- If a call fails: Twilio Console → **Monitor → Logs → Errors**. 95250 = addendum (1d step 3). 11200/64107 = URL or WebSocket problem; check `PUBLIC_BASE_URL` and Vercel → Logs.

---

## 5. Voices
1. Listen in the Twilio voice picker: https://www.twilio.com/docs/voice/conversationrelay/voice-configuration (and Console → Voice → **TwiML → Text-to-speech** to preview).
2. Choose, all **en-IN** with a matching **hi-IN** voice for Hindi/Hinglish:
   - Priya (female, warm), Meera (female, calm), Arjun (male, firm but polite), Mr. Rao (male, older, senior), Greeter (neutral).
   - The Google **Chirp3-HD** voices (e.g. `en-IN-Chirp3-HD-Kore`, `en-IN-Chirp3-HD-Charon`) sound most natural; Neural2 is the safe default.
3. Put each id in `lib/personas/<name>.ts` → `voice: { ttsProvider, voice, hindiVoice }`. Keep `ttsProvider` matching the voice (Google voices → `"Google"`, ElevenLabs ids → `"ElevenLabs"`). Or send the names to the developer.
4. Commit and push → Vercel redeploys.

**Check:** one voice call per persona; the four sound clearly different; ask a question in Hindi and the reply comes back in a Hindi voice, not English accent reading Hindi.

---

## 6. Kaggle notebooks
Files are in `notebooks/`. On https://www.kaggle.com → **Create → New Notebook → File → Import Notebook** → upload the `.ipynb`.

| Notebook | Settings | Inputs | Output → commit to `data/exports/` |
|---|---|---|---|
| `01_synthetic_portfolio` | CPU, Internet off | none | `portfolio.csv`, `customers_demo.json` |
| `02_propensity_model` | CPU | **Add Input** → dataset "Give Me Some Credit" | `propensity_model.json` |
| `03_voice_agent_eval` | **GPU T4 x2**, **Internet on** | Kaggle **Secrets** (Add-ons → Secrets): `NOVA_BASE_URL` = `https://<your-app>.vercel.app`, `EVAL_TOKEN` = same value as Vercel | `eval_results.json` |

Run each with **Run All**. Download outputs from the right panel (**Output → /kaggle/working**), copy them into `data/exports/`, then commit and push.
Notebook 01 is best run before the first `npm run seed` (see step 3).
Notebook 03 saves progress after every conversation; if Groq limits stop it, run it again later and it continues.

**Check:** `/evals` shows the scores and ROC chart; `npm test` now also runs the propensity parity test (it was skipped before).

---

## Final full check
`npm run sim:text -- --base https://<your-app>.vercel.app` runs 5 scripted conversations against the live site and prints pass/fail for each.

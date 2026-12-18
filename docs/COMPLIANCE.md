# Compliance and guardrails

BankersVoice is a demo for a **fictional bank with synthetic customers**. The rules below are modelled on Indian
fair-practice expectations for recovery and customer calls (RBI Fair Practices Code and its guidance on recovery agents:
no intimidation or harassment, no calls at odd hours, respect privacy, no contacting family or employers to shame the borrower).
They are enforced **in code**, not only in the prompt.

| Rule | Where enforced | Type |
|---|---|---|
| AI disclosure in the first line | `welcomeGreeting` of every persona (`lib/personas/*.ts`) | hard-coded |
| No amounts/dates before identity check | `get_account_summary`, `record_promise_to_pay`, `send_payment_link` refuse unless `identity_verified` (`lib/agent/tools.ts`) | tool |
| Max 2 identity attempts, then end (`no_contact`) | `verify_identity` | tool |
| Never ask for OTP/PIN/CVV/password/full number | Streaming filter on every chunk before speech (`checkAgentText`); blocked chunk is replaced with a safe line and a **hard** flag is logged | filter |
| Customer tries to share a secret | Detected pre-LLM, digits redacted before storage, agent stops them with a fixed line; the LLM never sees the digits | pre-LLM |
| No threats, police/jail, family/employer mentions, abuse | `checkAgentText` (`THREATS`, `ABUSE`) | filter |
| Calls only 08:00–19:00 IST | `/api/dial` refuses outside hours; `schedule_callback` refuses slots outside hours | code |
| Dispute or "stop calling" → pause collections | `raise_ticket(type=dispute|stop_calls)` sets `collections_paused`; new collections sessions for that customer are refused | tool + session |
| Promise to pay within 30 days, ≤ outstanding | `record_promise_to_pay` | tool |
| Handoffs only along allowed routes | `handoff_to_persona` checks `scenario.allowedHandoffs` | tool |
| Payments never on the call | `send_payment_link` creates a **mock** link only | tool |
| Pre-legal notice = information only | Scenario policy + threat filter | prompt + filter |
| Soft quality flags | >40 words, >1 question, amount before verification (`softChecks`) | post-turn |
| Post-call audit | Gemini JSON analysis adds `compliance_issues` with turn numbers (`lib/agent/postcall.ts`) | analysis |

## Not covered (demo scope)
DND/TRAI registration, consent records, call recording disclosures, real KYC. Never use this system to call real people.

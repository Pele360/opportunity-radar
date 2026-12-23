# Nakheel Voice Desk: a bilingual phone receptionist for clinics

**Twilio Voice AI Hackathon entry (Track 1: The Voice AI Agent).** Built on Twilio **ConversationRelay**.

Small clinics in Saudi Arabia and the Gulf miss calls all day: one receptionist, a waiting room, and phones
that ring in Arabic and English. Nakheel Voice Desk answers every call, in Saudi Arabic or English, and does real
work: it books and cancels appointments in the clinic's calendar, answers hours, prices, insurance and
location questions, sends an SMS confirmation, sends emergencies to 997 straight away, and hands the
caller to a human with a summary whenever they ask.

> The clinic, address, prices and insurers in `src/clinic.js` are fictional demo data.

## What a call sounds like

```
agent:  عيادة النخيل للعائلة ترحب بك. معك المساعد الصوتي، كيف أقدر أخدمك؟ For English, say English or press 2.
caller: السلام عليكم، ابي احجز موعد كشف اطفال بكرة الساعة خمس العصر
agent:  ممكن اسم المريض لو سمحت؟
caller: محمد العتيبي
agent:  للتأكيد: كشف أطفال، بكرة الساعة 5 مساءً، باسم محمد العتيبي. أأكد الحجز؟
caller: ايه أكد
agent:  تم الحجز بكرة الساعة 5 مساءً. رقم الحجز A 0 0 0 1. نرجو الحضور قبل الموعد بعشر دقائق. تبي شي ثاني؟
---
caller: English please                                  [language switch → en-US]
caller: Book a dental check-up tomorrow at 5 pm
agent:  5 PM isn't available. The closest times are 4:30 PM or 5:30 PM. Which one would you like?
caller: The second one
...
caller: أبي أكلم موظف الاستقبال                            [session ends → <Dial> to the front desk]
```

Run `npm run simulate` to play these calls against the real server without a Twilio account.

## How it works

```
Caller ──PSTN──▶ Twilio number ──webhook──▶ POST /voice ──TwiML──▶ <Connect><ConversationRelay … language="ar-SA">
                                                                      <Language code="ar-SA"/> <Language code="en-US"/>
Twilio STT/TTS ◀──────────── WebSocket /relay ────────────▶ Session (src/agent.js)
   setup / prompt / dtmf / interrupt  ──▶                     · intent rules + safety (emergency, human)
   ◀── text · language · end(handoffData)                     · booking state machine ─▶ Book (src/booking.js)
                                                              · optional LLM for open questions (src/llm.js)
<Connect action> ─▶ POST /after-relay ─▶ <Dial STAFF_NUMBER> when the agent handed off, else <Hangup/>
Staff dashboard  ─▶ GET /  (live bookings + call transcripts, polls /api/bookings and /api/calls)
SMS confirmation ─▶ Twilio Messages API (only when Twilio credentials are set)
```

Design choices that matter on a medical phone line:

- **Deterministic where it counts.** Prices, opening hours, free slots and bookings come from code and the
  clinic profile, never from a model, so the agent cannot invent a price or double-book a slot.
- **Safety first, at every step.** Emergency phrases in Arabic or English ("ألم في الصدر", "ضيق تنفس",
  "chest pain") interrupt any flow: the agent tells the caller to call 997 and ends the session.
  It never gives medical advice; the optional LLM is told to reply `HANDOFF` instead.
- **Saudi Arabic as it is spoken.** Normalises speech-to-text output (hamza forms, taa marbuta, Arabic-Indic
  digits), understands "بكرة", "بعد بكرة", "يوم الخميس", "الساعة أربع ونص العصر", and replies in Gulf
  register. "اثنين" (two) is not mistaken for Monday.
- **Language follows the caller.** Say "English"/"عربي", press 1/2, or just speak: the agent sends a
  ConversationRelay `language` message so STT and TTS switch mid-call.
- **Human handoff with context.** "ابي اكلم موظف" ends the AI session with `handoffData` (reason, language,
  what the caller was doing); `/after-relay` dials the front desk.
- **Signed webhooks.** With `TWILIO_AUTH_TOKEN` set, `/voice` and `/after-relay` reject requests without a
  valid `X-Twilio-Signature`.

## Run it

Requires Node.js 20+.

```bash
npm install
npm test            # 37 tests: parsing, booking, safety, language switching, full WebSocket calls
npm run simulate    # scripted Arabic + English + handoff calls over the real WebSocket
npm run demo:before # the same calls with the agent as it was before two booking bugs were fixed
npm run demo:after  # and with the current agent (both pin the clinic calendar to a Thursday)
PUBLIC_HOST=<your-public-host> npm start   # listens on :8080
```

Expose port 8080 over HTTPS/WSS (any host with a public TLS URL works: a cloud service, or a tunnel such as
ngrok during development), then in the Twilio Console set your phone number's **A call comes in** webhook
to `POST https://<PUBLIC_HOST>/voice`. ConversationRelay may need to be enabled on the account
(the hackathon rules say trial accounts can request a promo code).

| Variable | Purpose |
|---|---|
| `PUBLIC_HOST` | Public host name (no scheme) used for `wss://…/relay` and the `<Connect action>` URL |
| `STAFF_NUMBER` | Front-desk number to transfer to on handoff (E.164) |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_NUMBER` | Enables SMS confirmations and webhook signature checks |
| `AR_TTS_PROVIDER`, `AR_VOICE`, `AR_STT_PROVIDER`, `AR_SPEECH_MODEL` | Arabic voice settings (`EN_…` for English); unset uses Twilio defaults |
| `AR_LANG_CODE`, `EN_LANG_CODE` | Default `ar-SA` and `en-US` |
| `LLM_BASE_URL`, `LLM_MODEL`, `LLM_TIMEOUT_MS` | Optional LLM for open questions through any OpenAI-compatible server, e.g. an open-weight model on Ollama (`http://127.0.0.1:11434/v1`) |
| `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` | The same with the Anthropic API |
| `CLINIC_CONFIG` | Path to a JSON file overriding the demo clinic profile |
| `BOOKINGS_FILE` | Persist bookings to a JSON file |
| `SENTRY_DSN`, `SENTRY_RECORD_MESSAGES`, `SENTRY_ENVIRONMENT` | Agent tracing in Sentry (see below) |
| `VALIDATE_SIGNATURE=false` | Turn off signature checks (local testing only) |

A `Dockerfile` is included for any container host.

## Agent tracing with Sentry

Every caller turn is traced with Sentry's AI Agent conventions (`src/tracing.js`):

```
incoming call                            one trace per phone call; every span carries the CallSid as conversation id
└─ invoke_agent Nakheel Voice Desk       one span per caller turn (agent.intent, agent.stage, agent.stuck_turns)
├─ execute_tool find_free_slots          clinic calendar lookups
├─ execute_tool suggest_nearest_slots    when the asked time is taken
├─ execute_tool book_appointment         error status + error.type when the slot was lost
├─ execute_tool lookup_caller_bookings / cancel_appointment
├─ execute_tool escalate_emergency / transfer_to_staff
└─ chat <model>                          open questions only, with input/output token usage
```

Set `SENTRY_DSN` to send traces (Sentry → Dashboards → AI Agents, and Conversations). Phone numbers and patient names are
redacted from tool arguments; caller speech and replies are attached only with `SENTRY_RECORD_MESSAGES=true`.
Without a DSN the same spans are kept in memory and served at `GET /api/traces`.
`SENTRY_DSN=… LLM_BASE_URL=… LLM_MODEL=… npm run demo:after` produces a full set of traces without a phone line.

## Limits and next steps

- One appointment per time slot (one room); per-doctor calendars are the next step.
- The booking store is a JSON file; a clinic deployment would sync with its practice-management system.
- Reminder calls the day before (outbound ConversationRelay) and WhatsApp confirmations.

## License

MIT (see `LICENSE`).

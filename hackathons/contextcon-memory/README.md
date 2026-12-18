# Nakheel Shared Memory: a clinic voice desk that remembers callers, safely

**ContextCon: Remember Everything (Yugabyte × HackerEarth) entry.** Target: *Support* / *Medical records* track and
*Best use of shared memory*.

Small Gulf clinics take the same callers again and again: a mother booking for her kids, a regular dental patient.
Every call starts from zero ("name? which service? Arabic or English?"), and when the AI hands over to the front desk,
the receptionist starts from zero too. This add-on gives the bilingual (Saudi Arabic + English) voice receptionist
in [`../twilio-voice`](../twilio-voice) one **shared memory** that the phone agent, other agents (e.g. WhatsApp) and
the staff all read and write.

## What changes for the caller

```
=== Call 1 (new caller)
agent:  عيادة النخيل للعائلة ترحب بك ... For English, say English or press 2.
caller: English please / Book a dental check-up tomorrow at 5 pm / Sara Ali / yes
=== Front desk adds notes (same memory)
note "Prefers afternoon slots, usually brings two kids" -> saved
note "Diabetic, check sugar first"                      -> REFUSED (health_data)
=== Call 3 (returning)
agent:  Welcome back, Sara Ali. Want the same as last time? Just say "same as last time".
caller: same as last time          → dental check-up for Sara Ali pre-filled; only the day is asked
caller: can I talk to a receptionist
        [handoff to staff with context] returning caller (3 calls, 2 bookings); prefers English;
        patients: Sara Ali; last service: dental check-up; staff notes: Prefers afternoon slots, ...
```

Run it: `npm run demo` (prints the three calls above) · `npm test` (10 tests). Node 20+; first run
`npm ci` in `../twilio-voice` (the agent it extends).

## Memory with discernment

A clinic phone line hears health details, so the memory decides what it may keep:

| Rule | How |
|---|---|
| No raw phone numbers | callers keyed by salted SHA-256 (`MEMORY_SALT`) |
| Whitelist, not transcripts | only language, names booked, last service, counts, last outcome |
| No health data in notes | staff notes naming symptoms, diagnoses or medicines (Arabic + English) are refused with a reason |
| No contact numbers in notes | refused |
| Right to erasure (Saudi PDPL / GDPR) | `memory.forget(phone)` deletes profile and notes |
| Token-efficient context | handoff / LLM context is one line (< 400 chars), not whole transcripts |

## Architecture

```
Twilio ConversationRelay ─▶ RememberingSession (src/rememberingSession.js)
                               extends Session (../twilio-voice/src/agent.js, unchanged, 28 tests)
                               start(): recall → language + greeting      handle(): write back bookings,
                                                                           cancels, language, handoffs
                                        │
                                  CallerMemory (src/memory.js)  ◀── staff app / WhatsApp agent: addStaffNote, recall
                                        │
                     store: MemoryStore | FileStore | HttpContextStore (shared context engine, e.g. Meko)
```

### Using Meko as the shared context layer

ContextCon requires Meko (context engine on YugabyteDB) as the context layer. `HttpContextStore` is a small
key/value adapter whose URL shape is configurable, so it can be pointed at Meko's API without code changes:

```
MEKO_BASE_URL=<your Meko endpoint>     MEKO_API_KEY=<key>     MEKO_PATH_TEMPLATE=/v1/context/{ns}/{key}
MEMORY_SALT=<random string>
```

**To do before submitting:** sign up for Meko, read its API/MCP docs, and set `MEKO_PATH_TEMPLATE` (or adjust
`HttpContextStore.get/put/delete`) to Meko's real read/write calls; the default template is a placeholder, not
Meko's documented API. Then run `MEKO_BASE_URL=... npm run demo` and record the video.

## Files

- `src/memory.js`: CallerMemory, discernment rules, stores
- `src/rememberingSession.js`: memory-aware call session
- `scripts/demo.js`: three-call demo
- `test/memory.test.js`: 10 tests (hashing, whitelist, refused notes, erasure, Arabic + English returning calls,
  isolation between callers, file persistence, HTTP store)

The clinic, names and prices are fictional demo data. MIT licence (see repository root).

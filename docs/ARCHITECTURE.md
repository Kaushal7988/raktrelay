# RaktRelay Architecture

```
Family call ──► Twilio number ──► POST /twiml ──► <Connect><ConversationRelay>
                                                        │  wss (text frames)
                                                        ▼
                                              RelaySession (src/relay.js)
                                              en-IN / hi-IN, mid-call switch,
                                              barge-in, DTMF, drop-resume
                                                        │ confirmed slots
                                                        ▼
                                              Dispatcher (src/dispatcher.js)
                                              matching → parallel donor calls
                                              first-accept race → bridge
                                                   │            │
                                      donor calls (Gather 1/2)  │
                                                   │            ▼
                                      /donor-response ──► Conference (masked)
                                                        │
                                              SMS: same code word to both,
                                              stand-down to other donors
```

## Design choices judges should notice

1. **Deterministic critical slots.** The LLM may answer free-form questions,
   but blood group and units are extracted and cross-checked by rules
   (`src/intake.js`). A stressed caller is never matched on a hallucinated
   blood group.
2. **Atomic first-accept race.** The request state machine leaves
   `CALLING_DONORS` exactly once; later accepts are stood down automatically.
3. **Anti-scam by design.** Donation is announced as free on every call and
   SMS; family and donor verify each other with a shared code word; numbers
   stay masked inside the conference.
4. **Call-drop resurrection.** Session memory keyed by phone number; a
   dropped intake resumes exactly where it stopped, and continues over SMS.
5. **Self-supervision.** Every call is scored (latency, interruptions,
   language switches, completion, drop recovery) and shown, not hidden.
   `npm run eval` drives 50 simulated callers through the same protocol.
6. **Anti-fraud.** Twilio webhook signatures are validated when an auth
   token is configured, so strangers cannot trigger donor calls.

## Running it

- Simulation (no keys): `npm test && npm run eval && npm run demo`
- Server: `npm start` — `/health`, `/twiml`, `/relay` (WebSocket),
  `/twiml/donor`, `/donor-response`, `/simulate` (text simulator for judges),
  `/` dashboard.
- Live calls need: `RELAY_WS_URL`, `PUBLIC_BASE_URL`, `TWILIO_ACCOUNT_SID`,
  `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` (see `.env.example`).
  Conversation Relay requires an upgraded (non-trial) Twilio account.

# RaktRelay

**One call. Every matching donor rings.**

RaktRelay is a real-time voice dispatcher for urgent blood-donor search, built for the
Twilio Voice AI Hackathon (Track 1: The Voice AI Agent).

A family member calls one number and says, in English or Hinglish, what they need:
blood group, units, hospital, city, and urgency. RaktRelay confirms the details,
finds eligible compatible donors nearby, calls the best matches in parallel, and the
first donor who accepts is connected to the family. Everyone else gets a polite
stand-down message. Numbers stay masked until both sides consent.

## Why this wins

Most voice agents answer questions. RaktRelay *does work across multiple live calls*:
inbound intake, parallel outbound donor calls, first-accept race resolution,
conference bridging, and SMS confirmation — all orchestrated by one agent.

## Status

- [x] Donor compatibility + eligibility + ranking engine (`src/matching.js`)
- [x] Request state machine (`src/stateMachine.js`)
- [x] Simulated end-to-end demo (`npm run demo`)
- [x] Twilio Conversation Relay WebSocket server (`src/relay.js`)
- [x] Parallel outbound donor calls + conference bridge simulation (`src/dispatcher.js`)
- [x] Live dashboard (transcript, donor race, latency)
- [x] Evaluation harness: 50 simulated callers — English, Hinglish, Devanagari, ASR variants, self-corrections (`npm run eval`, 50/50)

## Run the simulation

```bash
npm test
npm run eval
npm run demo
```

No API keys needed for the simulation. Demo donors are fictional.

`npm start` serves `/health`, `/twiml`, the dashboard, and the Conversation
Relay WebSocket at `/relay`. Set `RELAY_WS_URL` to its public `wss://` URL
before pointing a Twilio number at `/twiml`; optionally set `LLM_API_KEY`
(OpenAI-compatible) for free-form questions — intake stays deterministic.

## Safety

Prototype for a hackathon. Donor data in this repo is simulated. RaktRelay never
gives medical advice, never shares a phone number without consent from both sides,
and always tells the caller to confirm with the hospital blood bank.

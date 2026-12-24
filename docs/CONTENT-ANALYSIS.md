# Content Analysis — before build (23 Dec 2026)

Sources: official hackathon page, official rules, Resources tab, Conversation
Relay / Agent Connect docs, early public submissions.

## What the official content actually says
- Track 1 wants "big work, not small talk": tool calling, real action taken,
  graceful handling of interruptions and callers changing their minds.
- Recommended paths: Agent Connect or Conversation Relay. Relay = fastest
  route, full control of prompts/tools; TAC = for agents beyond voice.
- Starter kits: OpenAI (Node), Anthropic (Node), Gemini (Python).
  Tutorials cover connect -> token streaming + interruptions -> tool calling.
- Level-up samples: multilingual mid-call switching, guardrails blueprint
  (caller verification, identity kept out of the model, human handoff).
- Judges are mostly Twilio Developer Evangelists + Senior Director Product
  Voice. They will recognise starter-kit clones instantly.
- Criteria: Tech Implementation (real-time speech, interruptions, latency,
  non-trivial code, AI model), Design (natural call, turn-taking, error
  handling), Impact, Innovation (beyond support bot), Presentation.
- Video: live call in first 10-15s, script first, cut dead air.
- Credits: $25 USD for India. Relay ~$0.07/min + carrier; outbound to Indian
  mobiles ~$0.05/min. LLM costs are separate. Test from browser is cheaper,
  but forum confirms judges also need a dialable number.
- Office hours: 13 Jan APJ, 18 Jan EMEA, 21 Jan Global. Discord for help.
- Participants already in the thousands; early submissions exist.

## Competition signals
- GoldenHour (India cyber-fraud voice responder) already submitted 5 Dec:
  Conversation Relay, en-IN/hi-IN mid-call switch, DTMF, SMS, text simulator
  speaking the same WebSocket protocol, signature validation, e2e tests.
  Lesson: Hindi switching alone is NOT a differentiator anymore.
- Persona/NPC and bilingual demos are common. Parallel outbound
  orchestration (one call -> many calls -> race -> bridge) is not seen yet.

## Build decisions locked from this analysis
1. Conversation Relay + Node.js (not TAC): fastest, full tool control;
   add SMS via Twilio API directly for cross-channel memory.
2. Languages: en-IN + hi-IN declared, Deepgram transcription, ElevenLabs
   voice; mid-call language switch message; DTMF fallback.
3. WebSocket protocol text simulator for judges + eval harness (same
   protocol as Twilio), signature validation on webhooks.
4. Differentiators stay: parallel donor race, anti-scam code word +
   no-payment rule, call-drop callback resurrection, self-supervision
   scorecard with published eval results.
5. Budget guardrails: text-first testing, short calls, usage trigger,
   browser test page for judges plus dialable number.
6. Attend 13 Jan APJ office hours with a working demo to get evangelist
   feedback before final submission.

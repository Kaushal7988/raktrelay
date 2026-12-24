# RaktRelay — Winning Plan (Twilio Voice AI Hackathon, Track 1)

Deadline: 25 Jan 2027, 5:00 PM PT = 26 Jan 2027, 6:30 AM IST. Solo entry.

## Official requirements (checked 23 Dec 2026, twilio.devpost.com + /rules)

- Real-time interactive voice agent using Conversation Relay or Agent Connect
  (recommended), or Media Streams / Elastic SIP Trunking.
- Track 1: agent/hotline that does real work.
- Submit: working agent, text description, public open-source repo (license visible
  at top), public YouTube demo video under 3 minutes, dialable phone number or
  outbound-call trigger for judges. Optional architecture write-up (we will include).
- Judges may judge from video/description alone — video must show live call in
  first 10–15 seconds.
- Judging (equal weight): Technological Implementation, Design, Potential Impact,
  Innovation/Idea, Presentation. Tie-break starts with Technological Implementation.
- Conversation Relay is NOT on trial accounts. Request the $25 promo code via the
  credit form by 22 Jan 2027 12 PM PT; first-come first-served; fulfillment paused
  23 Dec–4 Jan, so request immediately and expect it after 4 Jan.
- Winners announced 19 Feb 2027; claim within 10 business days; non-US winners may
  need W-8BEN; prize by bank transfer/mail after affidavit, within 60 days.

## Concept: RaktRelay — One call. Every matching donor rings.

Caller (family member, stressed, maybe no smartphone skills) calls and speaks
English/Hinglish. Agent collects + confirms: blood group, units, hospital, city,
urgency, callback number. Then it searches eligible compatible donors, calls top 3
in parallel with a mini voice agent, first "yes" wins, others stand down, winner is
bridged to the family (conference) or both get masked SMS with hospital + code.
Live dashboard shows transcript, donor race, and time-to-match.

### How it scores on every criterion

1. Technological Implementation: Conversation Relay inbound + parallel outbound
   calls + conference + SMS + tool calling + interruption handling + latency
   instrumentation + eval harness. Non-trivial, Twilio-native.
2. Design: calm, short turns; confirm-before-action; barge-in correction
   ("nahi, O negative hai"); graceful no-donor fallback (widen radius, blood-bank
   ticket, callback promise).
3. Potential Impact: India needs ~14.6M units/year with a persistent shortfall;
   replacement donors still supply ~25–30%. Families currently broadcast on
   WhatsApp and wait. RaktRelay cuts search to minutes, works from any phone,
   no app, no literacy barrier.
4. Innovation: not a support bot. The agent makes calls, runs a race, resolves it,
   and connects two strangers safely with consent + masking.
5. Presentation: 3-minute video opens mid-emergency; dashboard shows three phones
   ringing at once; donor accepts; family hears "donor mil gaya" in <90 seconds.

## Architecture

- Twilio Voice number -> TwiML <Connect><ConversationRelay> -> WebSocket server
- Node.js + TypeScript (or plain JS), Fastify/Express + ws
- LLM with streaming + tool calling (OpenAI/Anthropic/Gemini starter kit)
- Tools: create_request, search_donors, call_donors_parallel, bridge_call,
  send_sms, escalate_radius
- State machine per request (see src/stateMachine.js); Postgres/Supabase for
  donors + requests; Redis or in-memory for race locks (first-accept wins atomically)
- Dashboard: Next.js or single-page, WebSocket/SSE live updates
- Deploy: Fly.io/Render/Railway (public wss), keep alive through judging (4–16 Feb)

## Build timeline (33 days, solo)

- Week 0 (23–29 Dec): Register Devpost + Twilio, request $25 promo code NOW.
  Matching engine + state machine + simulation (done first). Conversation Relay
  hello-world with mock LLM responses.
- Week 1 (30 Dec–5 Jan): Real LLM intake, slot filling, confirmation, Hinglish,
  interruption handling. Donor seed data + dashboard v1.
- Week 2 (6–12 Jan): Parallel outbound donor calls, accept/decline, race lock,
  conference bridge, SMS. End-to-end demo works.
- Week 3 (13–19 Jan): Hardening: latency, error recovery, no-donor path, eval
  harness (50 simulated calls), real-user test calls with friends as donors.
- Week 4 (20–25 Jan): Video shoot (script below), Devpost write-up, architecture
  diagram, repo polish, submit by 24 Jan IST. Keep number funded through 16 Feb.

## Demo video script (<3 min)

- 0:00–0:15 Live call already ringing: "RaktRelay. Tell me the blood group and hospital."
  Caller: "O negative, two units, AIIMS Delhi, urgent hai."
- 0:15–0:45 Agent confirms, corrects an interruption, dashboard shows 3 donors ringing.
- 0:45–1:30 Split screen: donor phone answers mini-agent, says yes. Race resolves,
  others stand down. Family bridged: "Donor mil gaya hai."
- 1:30–2:15 SMS confirmation + dashboard metrics: time-to-match 78s, latency graph.
- 2:15–2:50 Architecture in 20 seconds + impact line + call the number yourself.

## Risks and mitigations

- Promo code delay -> build everything in simulation first; Media Streams fallback.
- Judges calling from US -> English-first greeting, Hinglish optional; US number.
- Donor privacy -> simulated donors for demo; consent + masking by design.
- Medical safety -> no advice, hospital confirmation disclaimer, prototype framing.
- Cost -> $25 promo + strict call caps, rate limiting, abuse guard on outbound.

// RaktRelay server.
// - GET  /health   liveness for deployment checks
// - POST /twiml    Twilio voice webhook -> Conversation Relay TwiML
// - WS   /relay    Conversation Relay session (src/relay.js)
// - GET  /         live dashboard (demo simulation until credit lands)
//
// Before going live: set RELAY_WS_URL to the public wss:// URL of /relay,
// and validate the X-Twilio-Signature header on the upgrade request
// (Twilio docs: voice/conversationrelay/websocket-messages).

const http = require("http");
const fs = require("fs");
const path = require("path");
const { RelaySession } = require("./relay");
const { SessionStore } = require("./session");
const { createLlm } = require("./llm");
const donors = require("./donors.seed.json");
const { Dispatcher, SimulatedTelephony, TwilioTelephony, donorCallTwiml, conferenceTwiml } = require("./dispatcher");

// Real telephony once promo credit upgrades the account; simulated until then.
const telephony = process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM_NUMBER
  ? new TwilioTelephony({
      accountSid: process.env.TWILIO_ACCOUNT_SID,
      authToken: process.env.TWILIO_AUTH_TOKEN,
      fromNumber: process.env.TWILIO_FROM_NUMBER,
      baseUrl: process.env.PUBLIC_BASE_URL || "",
    })
  : new SimulatedTelephony();
const dispatcher = new Dispatcher({ telephony, donors, onEvent: (e) => console.log("[dispatch]", e.type, e.requestId || "") });
const { isValidTwilioRequest } = require("./signature");

const PORT = process.env.PORT || 8080;
const RELAY_URL = process.env.RELAY_WS_URL || "wss://example.invalid/relay";
const sessions = new SessionStore(); // shared: call-drop callback + SMS continue here

function twiml() {
  return `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Connect>
    <ConversationRelay url="${RELAY_URL}" language="en-IN" ttsProvider="ElevenLabs" dtmfDetection="true" interruptible="any" hints="blood group,O negative,A positive,B positive,AB positive,hospital,unit,chahiye,khoon,aspataal" />
  </Connect>
</Response>`;
}

const server = http.createServer((req, res) => {
  if (req.url === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    return res.end(JSON.stringify({ ok: true, service: "raktrelay" }));
  }
  if (req.url === "/twiml" && req.method === "POST") {
    res.writeHead(200, { "Content-Type": "text/xml" });
    return res.end(twiml());
  }
  const url = new URL(req.url, "http://localhost");
  if (url.pathname === "/twiml/donor") {
    const request = dispatcher.active.get(url.searchParams.get("requestId"));
    const slots = request ? request.details : { bloodGroup: "O-", units: 1, hospital: "the hospital" };
    res.writeHead(200, { "Content-Type": "text/xml" });
    return res.end(donorCallTwiml(slots, {
      actionUrl: `/donor-response?requestId=${url.searchParams.get("requestId")}&donorId=${url.searchParams.get("donorId")}`,
      language: request ? request.language : "en",
    }));
  }
  if (url.pathname === "/simulate" && req.method === "POST") {
    // Text simulator for judges: same RelaySession protocol, no phone needed.
    let body = "";
    req.on("data", (chunk) => { body += chunk; });
    return req.on("end", async () => {
      let payload = {};
      try { payload = JSON.parse(body || "{}"); } catch { /* empty */ }
      const replies = [];
      const relay = new RelaySession({ send: (m) => replies.push(m), sessions: new SessionStore(), donors, llm: createLlm() });
      await relay.handle({ type: "setup", callSid: "SIM", from: payload.from || "+910000000000" });
      for (const line of payload.messages || []) {
        await relay.handle({ type: "prompt", voicePrompt: line, last: true });
      }
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ replies, scorecard: relay.close() }));
    });
  }
  if (url.pathname === "/donor-response" && req.method === "POST") {
    let body = "";
    req.on("data", (chunk) => { body += chunk; });
    return req.on("end", () => {
      const params = Object.fromEntries(new URLSearchParams(body));
      const valid = isValidTwilioRequest({
        authToken: process.env.TWILIO_AUTH_TOKEN,
        url: `${process.env.PUBLIC_BASE_URL || ""}${req.url}`,
        params,
        signature: req.headers["x-twilio-signature"],
      });
      if (!valid) { res.writeHead(403); return res.end("invalid signature"); }
      const digit = params.Digits;
      const result = dispatcher.handleDonorDigit(url.searchParams.get("requestId"), url.searchParams.get("donorId"), digit);
      res.writeHead(200, { "Content-Type": "text/xml" });
      res.end(result.winner
        ? conferenceTwiml(`raktrelay-${url.searchParams.get("requestId")}`, { announce: "Dhanyavaad! Main aapko family se jod raha hoon." })
        : `<?xml version="1.0" encoding="UTF-8"?>\n<Response><Say>Dhanyavaad.</Say></Response>`);
    });
  }
  if (req.url === "/" || req.url === "/dashboard") {
    const file = path.join(__dirname, "..", "public", "dashboard.html");
    res.writeHead(200, { "Content-Type": "text/html" });
    return res.end(fs.readFileSync(file));
  }
  res.writeHead(404);
  res.end("not found");
});

function attachRelay(httpServer) {
  let WebSocketServer;
  try {
    ({ WebSocketServer } = require("ws"));
  } catch {
    console.warn("ws package not installed; /relay disabled (npm install)");
    return null;
  }
  const wss = new WebSocketServer({ noServer: true });
  httpServer.on("upgrade", (req, socket, head) => {
    if (!req.url.startsWith("/relay")) return socket.destroy();
    wss.handleUpgrade(req, socket, head, (ws) => {
      const relay = new RelaySession({
        send: (msg) => ws.readyState === ws.OPEN && ws.send(JSON.stringify(msg)),
        sessions,
        donors,
        llm: createLlm(),
        onEvent: (e) => console.log("[relay]", relay.callSid || "-", e.type),
      });
      ws.on("message", (data) => relay.handle(data.toString()));
      ws.on("close", () => console.log("[relay] scorecard", JSON.stringify(relay.close())));
    });
  });
  return wss;
}

if (require.main === module) {
  attachRelay(server);
  server.listen(PORT, () => console.log(`RaktRelay listening on ${PORT} (relay: ${RELAY_URL})`));
}

module.exports = { server, twiml, attachRelay };

const test = require("node:test");
const assert = require("node:assert");
const { RelaySession } = require("../src/relay");
const { SessionStore } = require("../src/session");
const donors = require("../src/donors.seed.json");

function harness(opts = {}) {
  const sent = [];
  const sessions = opts.sessions || new SessionStore();
  const relay = new RelaySession({ send: (m) => sent.push(m), sessions, donors, ...opts });
  return { sent, sessions, relay, texts: () => sent.filter((m) => m.type === "text").map((m) => m.token) };
}

test("setup greets, Hinglish prompt switches language and asks for hospital", async () => {
  const { relay, sent, texts } = harness();
  await relay.handle({ type: "setup", callSid: "CA1", from: "+919999999999", to: "+15550000000" });
  assert.match(texts()[0], /RaktRelay/);
  await relay.handle({ type: "prompt", voicePrompt: "bhai jaldi O negative ke do unit chahiye", lang: "hi", last: true });
  assert.ok(sent.some((m) => m.type === "language" && m.ttsLanguage === "hi-IN"));
  assert.match(texts().at(-1), /hospital/i);
});

test("complete intake confirms, then yes rings matching donors with anti-scam line", async () => {
  const { relay, texts } = harness();
  await relay.handle({ type: "setup", callSid: "CA2", from: "+919888888888" });
  await relay.handle({ type: "prompt", voicePrompt: "I need 2 units of O negative at City Hospital", lang: "en-US", last: true });
  assert.match(texts().at(-1), /confirm/i);
  await relay.handle({ type: "prompt", voicePrompt: "yes correct", lang: "en-US", last: true });
  assert.match(texts().at(-1), /calling 3 matching donors/);
  assert.match(texts().at(-1), /always free/);
  assert.ok(relay.events.some((e) => e.type === "donors_ringing" && e.count === 3));
});

test("partial prompts and junk frames never crash or reply", async () => {
  const { relay, sent } = harness();
  await relay.handle("not json");
  await relay.handle({ type: "prompt", voicePrompt: "O neg", last: false });
  assert.equal(sent.length, 0);
});

test("dropped call keeps slots; next setup resumes where it stopped", async () => {
  const sessions = new SessionStore();
  const first = harness({ sessions });
  await first.relay.handle({ type: "setup", callSid: "CA3", from: "+917777777777" });
  await first.relay.handle({ type: "prompt", voicePrompt: "2 units of O negative at City Hospital", last: true });
  const card = first.relay.close();
  assert.ok(first.relay.events.some((e) => e.type === "call_dropped"));
  assert.ok(card.score < 100);

  const second = harness({ sessions });
  await second.relay.handle({ type: "setup", callSid: "CA4", from: "+917777777777" });
  assert.match(second.texts()[0], /calling back/);
  assert.match(second.texts()[0], /O-/);
  assert.equal(second.relay.awaitingConfirm, true);
});

test("interrupt is recorded as handled; DTMF 1 confirms", async () => {
  const { relay, texts } = harness();
  await relay.handle({ type: "setup", callSid: "CA5", from: "+916666666666" });
  await relay.handle({ type: "prompt", voicePrompt: "2 units of O negative at City Hospital", last: true });
  await relay.handle({ type: "interrupt", utteranceUntilInterrupt: "wait", durationUntilInterruptMs: 300 });
  await relay.handle({ type: "dtmf", digit: "1" });
  assert.ok(relay.events.some((e) => e.type === "interruption" && e.handled));
  assert.match(texts().at(-1), /matching donors/);
});

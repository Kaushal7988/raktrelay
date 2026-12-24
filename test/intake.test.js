const { test } = require("node:test");
const assert = require("node:assert");
const { extractSlots, missingSlots, nextPrompt } = require("../src/intake");
const { generateCodeWord, verificationSms } = require("../src/verification");
const { SessionStore } = require("../src/session");
const { scoreCall } = require("../src/scorecard");

test("Hinglish intake extracts group, units, urgency", () => {
  const s = extractSlots("Bhaiya jaldi O negative ke do unit chahiye, bahut urgent hai");
  assert.strictEqual(s.bloodGroup, "O-");
  assert.strictEqual(s.units, 2);
  assert.strictEqual(s.urgency, "high");
  assert.strictEqual(s.language, "hi");
});

test("English intake with hospital completes slots", () => {
  const s = extractSlots("We need 1 unit of AB positive at City Hospital, please hurry");
  assert.strictEqual(s.bloodGroup, "AB+");
  assert.strictEqual(s.units, 1);
  assert.strictEqual(s.hospital, "City Hospital");
  assert.deepStrictEqual(missingSlots(s), []);
  assert.match(nextPrompt(s), /confirm/i);
});

test("missing hospital is asked in caller's language", () => {
  const s = extractSlots("O positive ke teen unit chahiye");
  assert.deepStrictEqual(missingSlots(s), ["hospital"]);
  assert.match(nextPrompt(s), /hospital/i);
});

test("code word pair is two different words and SMS warns about scams", () => {
  const word = generateCodeWord(() => 0);
  const [a, b] = word.split("-");
  assert.notStrictEqual(a, b);
  const sms = verificationSms({ codeWord: word, bloodGroup: "O-", hospital: "City Hospital", role: "donor" });
  assert.match(sms, /FREE/);
  assert.match(sms, /scam/i);
});

test("dropped call resumes with remembered slots", () => {
  const store = new SessionStore();
  store.update("+919999999999", { slots: { bloodGroup: "O-", units: 2, hospital: "City Hospital", language: "hi" } });
  const greeting = store.resumeGreeting("+919999999999");
  assert.match(greeting, /O-/);
  assert.match(greeting, /City Hospital/);
});

test("scorecard rewards fast, completed, recovered calls", () => {
  const good = scoreCall([
    { type: "response", latencyMs: 700 },
    { type: "interruption", handled: true },
    { type: "call_dropped" },
    { type: "call_recovered" },
    { type: "task_completed" },
  ]);
  assert.strictEqual(good.score, 100);
  assert.strictEqual(good.droppedAndRecovered, true);
  const bad = scoreCall([{ type: "response", latencyMs: 3000 }, { type: "interruption", handled: false }]);
  assert.ok(bad.score < 60);
});

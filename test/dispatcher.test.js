const { test } = require("node:test");
const assert = require("node:assert");
const { Dispatcher, SimulatedTelephony, donorCallTwiml, conferenceTwiml } = require("../src/dispatcher");
const donors = require("../src/donors.seed.json");

const slots = { bloodGroup: "O-", units: 2, hospital: "City Hospital" };

test("parallel race: first accept wins, others stood down, code word sent", async () => {
  const oNeg = donors.filter((d) => d.bloodGroup === "O-");
  const outcomes = {};
  oNeg.forEach((d, i) => { outcomes[d.id] = { answer: "accept", afterMs: 30 + i * 40 }; });
  const telephony = new SimulatedTelephony(outcomes);
  const events = [];
  const dispatcher = new Dispatcher({ telephony, donors, onEvent: (e) => events.push(e), raceTimeoutMs: 2000 });

  const result = await dispatcher.dispatch({ familyPhone: "+919999999999", slots, language: "hi" });

  assert.ok(result.matched, "a donor matched");
  assert.strictEqual(result.request.status, "COMPLETED");
  assert.ok(telephony.calls.length >= 2, "donors rang in parallel");
  assert.strictEqual(telephony.conferences.length, 1, "family and donor bridged");
  const codeSms = telephony.sms.filter((s) => s.body.includes(result.codeWord));
  assert.strictEqual(codeSms.length, 2, "family and donor got the same code word");
  assert.ok(codeSms.every((s) => /FREE/.test(s.body)), "anti-scam free warning in SMS");
  const standDowns = telephony.sms.filter((s) => /zaroorat nahi/.test(s.body));
  assert.strictEqual(standDowns.length, telephony.calls.length - 1);
  assert.ok(result.timeToMatchMs < 2000);
  assert.ok(events.some((e) => e.type === "task_completed"));
});

test("no donor accepts: request ends NO_DONOR, nobody bridged", async () => {
  const outcomes = {};
  donors.forEach((d) => { outcomes[d.id] = { answer: "decline", afterMs: 10 }; });
  const telephony = new SimulatedTelephony(outcomes);
  const dispatcher = new Dispatcher({ telephony, donors, raceTimeoutMs: 2000 });
  const result = await dispatcher.dispatch({ familyPhone: "+919999999999", slots });
  assert.strictEqual(result.matched, null);
  assert.strictEqual(result.request.status, "NO_DONOR");
  assert.strictEqual(telephony.conferences.length, 0);
});

test("donor TwiML speaks Hindi prompt with press-1 accept", () => {
  const xml = donorCallTwiml(slots, { actionUrl: "https://example.com/donor-response", language: "hi" });
  assert.match(xml, /hi-IN/);
  assert.match(xml, /1 dabaiye/);
  assert.match(xml, /free/);
});

test("conference TwiML joins masked room", () => {
  const xml = conferenceTwiml("raktrelay-req-1", { announce: "Donor mil gaya hai." });
  assert.match(xml, /<Conference/);
  assert.match(xml, /raktrelay-req-1/);
});

const test = require("node:test");
const assert = require("node:assert");
const { findDonors, compatibleGroups } = require("../src/matching");
const { BloodRequest } = require("../src/stateMachine");
const donors = require("../src/donors.seed.json");

const NOW = new Date("2026-12-23T00:00:00Z");

test("O- recipient only matches O- donors", () => {
  assert.deepStrictEqual(compatibleGroups("O-"), ["O-"]);
  const found = findDonors(donors, { bloodGroup: "O-" }, { now: NOW });
  assert.ok(found.every((d) => d.bloodGroup === "O-"));
});

test("recent donors are ineligible (90-day gap)", () => {
  const found = findDonors(donors, { bloodGroup: "O-" }, { now: NOW, limit: 10 });
  assert.ok(!found.some((d) => d.id === "d4"));
});

test("first accept wins the race, second is stood down", () => {
  const req = new BloodRequest({ bloodGroup: "O-" });
  req.transition("CONFIRMING"); req.transition("SEARCHING"); req.transition("CALLING_DONORS");
  assert.strictEqual(req.acceptDonor({ id: "a" }), true);
  assert.strictEqual(req.acceptDonor({ id: "b" }), false);
  assert.strictEqual(req.matchedDonor.id, "a");
});

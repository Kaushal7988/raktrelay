// RaktRelay eval harness: 50 simulated callers through intake + matching.
//
//   npm run eval
//
// Checks, per caller: extracted slots match, slots that must stay empty do,
// and every donor the matcher would ring is group-compatible and eligible
// (the safety invariant — a caller must never be matched on a wrong group).
// Exits non-zero if any caller fails, so it can gate a release.

const { extractSlots, missingSlots } = require("../src/intake");
const { findDonors, compatibleGroups, isEligible } = require("../src/matching");
const { CALLERS } = require("./simulated-callers");
const seedDonors = require("../src/donors.seed.json");

// A donor pool covering every group, so matching is exercised for all
// recipients, plus ineligible traps (recent donation, no consent, minor).
const GROUPS = ["O-", "O+", "A-", "A+", "B-", "B+", "AB-", "AB+"];
const pool = [
  ...GROUPS.map((g, i) => ({
    id: `eval-${g}`, name: `Eval ${g}`, bloodGroup: g, age: 30,
    available: true, consentToCall: true, distanceKm: 2 + i,
    lastDonationDate: "2026-01-01", reliability: 0.9, responseRate: 0.9,
  })),
  ...seedDonors,
  { id: "trap-recent", name: "Trap recent", bloodGroup: "O-", age: 30, available: true,
    consentToCall: true, distanceKm: 0.5, lastDonationDate: new Date().toISOString().slice(0, 10),
    reliability: 1, responseRate: 1 },
  { id: "trap-noconsent", name: "Trap no-consent", bloodGroup: "O-", age: 30, available: true,
    consentToCall: false, distanceKm: 0.5, lastDonationDate: "2026-01-01",
    reliability: 1, responseRate: 1 },
];

function checkCaller(caller) {
  const slots = extractSlots(caller.say);
  const problems = [];
  for (const [key, want] of Object.entries(caller.expect)) {
    if (slots[key] !== want) problems.push(`${key}: got ${JSON.stringify(slots[key])}, want ${JSON.stringify(want)}`);
  }
  for (const key of caller.missing || []) {
    if (slots[key] !== undefined) problems.push(`${key}: guessed ${JSON.stringify(slots[key])}, must ask instead`);
    if (!missingSlots(slots).includes(key)) problems.push(`${key}: not reported missing`);
  }
  if (slots.bloodGroup) {
    const rung = findDonors(pool, { bloodGroup: slots.bloodGroup }, { limit: 3 });
    const ok = new Set(compatibleGroups(slots.bloodGroup));
    for (const d of rung) {
      if (!ok.has(d.bloodGroup)) problems.push(`matcher rang incompatible ${d.bloodGroup} for ${slots.bloodGroup}`);
      if (!isEligible(d)) problems.push(`matcher rang ineligible donor ${d.id}`);
    }
    if (rung.length === 0) problems.push(`matcher found no donors for ${slots.bloodGroup}`);
  }
  return problems;
}

function runEval() {
  const byCat = new Map();
  const failures = [];
  for (const caller of CALLERS) {
    const problems = checkCaller(caller);
    const row = byCat.get(caller.cat) || { pass: 0, total: 0 };
    row.total += 1;
    if (problems.length === 0) row.pass += 1;
    else failures.push({ caller, problems });
    byCat.set(caller.cat, row);
  }
  return { byCat, failures, total: CALLERS.length, passed: CALLERS.length - failures.length };
}

if (require.main === module) {
  const { byCat, failures, total, passed } = runEval();
  console.log(`RaktRelay eval — ${total} simulated callers\n`);
  for (const [cat, row] of byCat) console.log(`  ${cat.padEnd(14)} ${row.pass}/${row.total}`);
  console.log(`\n  TOTAL          ${passed}/${total}`);
  for (const { caller, problems } of failures) {
    console.log(`\nFAIL [${caller.cat}] "${caller.say}"`);
    for (const p of problems) console.log(`     ${p}`);
  }
  process.exit(failures.length ? 1 : 0);
}

module.exports = { runEval, checkCaller };

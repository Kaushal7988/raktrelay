// Simulated end-to-end call. No Twilio account needed.
// Run: npm run demo
const { findDonors } = require("./matching");
const { BloodRequest } = require("./stateMachine");
const donors = require("./donors.seed.json");

const started = Date.now();
const say = (who, text) => console.log(`${who.padEnd(10)} ${text}`);

say("CALLER", "Hello, mujhe O negative blood chahiye, two units, AIIMS Delhi. Urgent hai.");
say("RAKTRELAY", "Samajh gaya. Confirm kar raha hoon: O negative, 2 units, AIIMS Delhi. Sahi hai?");
say("CALLER", "Haan, bilkul sahi.");

const request = new BloodRequest({
  bloodGroup: "O-", units: 2, hospital: "AIIMS Delhi", city: "Delhi", urgency: "urgent",
});
request.transition("CONFIRMING");
request.transition("SEARCHING");

const matches = findDonors(donors, request.details, { limit: 3 });
say("RAKTRELAY", `${matches.length} eligible donors mil gaye. Teeno ko ek saath call kar raha hoon. Line par rahiye.`);
matches.forEach((d) => say("DIALING", `${d.name} (${d.bloodGroup}, ${d.distanceKm} km, score ${d.score})`));

request.transition("CALLING_DONORS");

// Simulate the race: second donor answers first and accepts.
const winner = matches[1] || matches[0];
if (request.acceptDonor(winner)) {
  say("DONOR", `${winner.name}: Haan, main aa sakti hoon. 40 minute mein pahunch jaungi.`);
  matches.filter((d) => d !== winner).forEach((d) =>
    say("STAND-DOWN", `${d.name} ko message gaya: donor mil gaya hai, dhanyavaad.`));
  request.transition("BRIDGED");
  say("RAKTRELAY", `Donor mil gaya hai. ${winner.name} ko aapse jod raha hoon. Hospital blood bank se confirm zaroor karein.`);
  request.transition("COMPLETED");
}

const seconds = Math.max(1, Math.round((Date.now() - started) / 1000));
console.log(`\nMatched in simulation. Status: ${request.status}. ` +
  `Real target: time-to-match under 90 seconds (simulated run: ${seconds}s).`);

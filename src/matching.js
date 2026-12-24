// Donor compatibility, eligibility and ranking for RaktRelay.
// Pure functions, no dependencies: easy to test and to explain to judges.

const COMPATIBLE_DONORS = {
  "O-": ["O-"],
  "O+": ["O-", "O+"],
  "A-": ["O-", "A-"],
  "A+": ["O-", "O+", "A-", "A+"],
  "B-": ["O-", "B-"],
  "B+": ["O-", "O+", "B-", "B+"],
  "AB-": ["O-", "A-", "B-", "AB-"],
  "AB+": ["O-", "O+", "A-", "A+", "B-", "B+", "AB-", "AB+"],
};

const MIN_DONATION_GAP_DAYS = 90;

function compatibleGroups(recipientGroup) {
  const groups = COMPATIBLE_DONORS[recipientGroup];
  if (!groups) throw new Error(`Unknown blood group: ${recipientGroup}`);
  return groups;
}

function daysSince(dateString, now = new Date()) {
  return Math.floor((now - new Date(dateString)) / 86400000);
}

function isEligible(donor, now = new Date()) {
  if (!donor.available || !donor.consentToCall) return false;
  if (donor.age < 18 || donor.age > 65) return false;
  if (donor.lastDonationDate && daysSince(donor.lastDonationDate, now) < MIN_DONATION_GAP_DAYS) {
    return false;
  }
  return true;
}

// Rank: exact group first (save universal O- for those who truly need it),
// then distance, reliability, and past response rate.
function scoreDonor(donor, request) {
  let score = 100;
  if (donor.bloodGroup === request.bloodGroup) score += 25;
  if (donor.bloodGroup === "O-" && request.bloodGroup !== "O-") score -= 15;
  score -= Math.min(donor.distanceKm, 50) * 1.2;
  score += (donor.reliability ?? 0.5) * 20;
  score += (donor.responseRate ?? 0.5) * 15;
  return Math.round(score * 10) / 10;
}

function findDonors(donors, request, { limit = 3, now = new Date() } = {}) {
  const groups = new Set(compatibleGroups(request.bloodGroup));
  return donors
    .filter((d) => groups.has(d.bloodGroup) && isEligible(d, now))
    .map((d) => ({ ...d, score: scoreDonor(d, request) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

module.exports = { compatibleGroups, isEligible, scoreDonor, findDonors, MIN_DONATION_GAP_DAYS };

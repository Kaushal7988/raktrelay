// Request lifecycle. The first-accept race is resolved atomically here:
// once status leaves CALLING_DONORS, later accepts are politely stood down.

const TRANSITIONS = {
  INTAKE: ["CONFIRMING", "CANCELLED"],
  CONFIRMING: ["SEARCHING", "INTAKE", "CANCELLED"],
  SEARCHING: ["CALLING_DONORS", "NO_DONOR", "CANCELLED"],
  CALLING_DONORS: ["MATCHED", "NO_DONOR", "CANCELLED"],
  MATCHED: ["BRIDGED", "CANCELLED"],
  BRIDGED: ["COMPLETED"],
  NO_DONOR: ["SEARCHING", "COMPLETED"], // widen radius and search again
  COMPLETED: [],
  CANCELLED: [],
};

class BloodRequest {
  constructor(details) {
    this.details = details;
    this.status = "INTAKE";
    this.matchedDonor = null;
    this.history = [{ status: "INTAKE", at: new Date().toISOString() }];
  }

  transition(next) {
    if (!TRANSITIONS[this.status].includes(next)) {
      throw new Error(`Invalid transition ${this.status} -> ${next}`);
    }
    this.status = next;
    this.history.push({ status: next, at: new Date().toISOString() });
    return this.status;
  }

  // Returns true only for the first donor to accept.
  acceptDonor(donor) {
    if (this.status !== "CALLING_DONORS") return false;
    this.matchedDonor = donor;
    this.transition("MATCHED");
    return true;
  }
}

module.exports = { BloodRequest, TRANSITIONS };

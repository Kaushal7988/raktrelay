// Parallel donor dispatch: the heart of RaktRelay.
//
// One confirmed request -> the top matching donors ring AT THE SAME TIME.
// First acceptance wins atomically; everyone else gets a polite stand-down.
// Winner and family are bridged into a conference with masked numbers and
// receive the same anti-scam code word by SMS.
//
// Telephony is injectable: SimulatedTelephony for tests/demo, and
// TwilioTelephony (REST via fetch, no SDK dependency) for real calls once
// promo credit upgrades the account.

const { BloodRequest } = require("./stateMachine");
const { findDonors } = require("./matching");
const { generateCodeWord, verificationSms } = require("./verification");

const DONOR_PROMPT = {
  en: (r) =>
    `Hello, this is RaktRelay. A patient at ${r.hospital} urgently needs ${r.units} unit of ${r.bloodGroup} blood. ` +
    `Blood donation is always free. Press 1 if you can donate today, press 2 if you cannot.`,
  hi: (r) =>
    `Namaste, main RaktRelay hoon. ${r.hospital} mein ek mareez ko ${r.bloodGroup} ke ${r.units} unit khoon ki turant zaroorat hai. ` +
    `Blood donation hamesha free hota hai. Agar aap aaj donate kar sakte hain to 1 dabaiye, nahi to 2 dabaiye.`,
};

function donorCallTwiml(request, { actionUrl, language = "en" } = {}) {
  const lang = language === "hi" ? "hi-IN" : "en-IN";
  return `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Gather numDigits="1" action="${actionUrl}" method="POST" timeout="12">
    <Say language="${lang}">${DONOR_PROMPT[language](request)}</Say>
  </Gather>
  <Say language="${lang}">${language === "hi" ? "Dhanyavaad." : "Thank you."}</Say>
</Response>`;
}

function conferenceTwiml(roomName, { announce } = {}) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  ${announce ? `<Say>${announce}</Say>` : ""}
  <Dial><Conference beep="false" startConferenceOnEnter="true" endConferenceOnExit="false">${roomName}</Conference></Dial>
</Response>`;
}

class SimulatedTelephony {
  // outcomes: { [donorId]: { answer: "accept"|"decline"|"no_answer", afterMs } }
  constructor(outcomes = {}) {
    this.outcomes = outcomes;
    this.calls = [];
    this.sms = [];
    this.conferences = [];
  }
  async callDonor(donor, request, onResult) {
    this.calls.push({ to: donor.phone, donorId: donor.id });
    const outcome = this.outcomes[donor.id] || { answer: "no_answer", afterMs: 50 };
    setTimeout(() => onResult(donor, outcome.answer), outcome.afterMs ?? 50);
    return { callSid: `SIM-${donor.id}` };
  }
  async sendSms(to, body) {
    this.sms.push({ to, body });
    return { sid: `SIM-SMS-${this.sms.length}` };
  }
  async bridge(roomName, parties) {
    this.conferences.push({ roomName, parties });
    return { roomName };
  }
}

class TwilioTelephony {
  constructor({ accountSid, authToken, fromNumber, baseUrl }) {
    this.accountSid = accountSid;
    this.authToken = authToken;
    this.fromNumber = fromNumber;
    this.baseUrl = baseUrl; // public https origin of this server
  }
  async api(pathname, params) {
    const res = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${this.accountSid}${pathname}`,
      {
        method: "POST",
        headers: {
          Authorization: "Basic " + Buffer.from(`${this.accountSid}:${this.authToken}`).toString("base64"),
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams(params),
      }
    );
    if (!res.ok) throw new Error(`Twilio API ${res.status}: ${await res.text()}`);
    return res.json();
  }
  async callDonor(donor, request) {
    // Real flow: Twilio fetches donor TwiML from our webhook; the Gather
    // action posts the digit back to /donor-response, which resolves the race.
    const data = await this.api("/Calls.json", {
      To: donor.phone,
      From: this.fromNumber,
      Url: `${this.baseUrl}/twiml/donor?requestId=${request.id}&donorId=${donor.id}`,
      StatusCallback: `${this.baseUrl}/donor-status?requestId=${request.id}&donorId=${donor.id}`,
      Timeout: "25",
    });
    return { callSid: data.sid };
  }
  async sendSms(to, body) {
    const data = await this.api("/Messages.json", { To: to, From: this.fromNumber, Body: body });
    return { sid: data.sid };
  }
  async bridge(roomName) {
    return { roomName }; // parties are redirected into the conference via call update
  }
}

let requestCounter = 0;

class Dispatcher {
  constructor({ telephony, donors = [], onEvent = () => {}, raceTimeoutMs = 45000 }) {
    this.telephony = telephony;
    this.donors = donors;
    this.onEvent = onEvent;
    this.raceTimeoutMs = raceTimeoutMs;
    this.active = new Map();
  }

  emit(type, data = {}) {
    this.onEvent({ type, at: new Date().toISOString(), ...data });
  }

  async dispatch({ familyPhone, slots, language = "en" }) {
    const request = new BloodRequest(slots);
    request.id = `req-${++requestCounter}`;
    request.familyPhone = familyPhone;
    request.language = language;
    this.active.set(request.id, request);
    const startedAt = Date.now();

    request.transition("CONFIRMING");
    request.transition("SEARCHING");
    const matches = findDonors(this.donors, slots, { limit: 3 });
    if (!matches.length) {
      request.transition("NO_DONOR");
      this.emit("no_donor", { requestId: request.id });
      return { request, matched: null, timeToMatchMs: null };
    }

    request.transition("CALLING_DONORS");
    this.emit("donors_ringing", { requestId: request.id, count: matches.length });

    const winner = await this.race(request, matches);

    if (!winner) {
      if (request.status === "CALLING_DONORS") request.transition("NO_DONOR");
      this.emit("race_timeout", { requestId: request.id });
      return { request, matched: null, timeToMatchMs: null };
    }

    const codeWord = generateCodeWord();
    request.codeWord = codeWord;
    const roomName = `raktrelay-${request.id}`;
    await this.telephony.bridge(roomName, [familyPhone, winner.phone]);
    request.transition("BRIDGED");

    await Promise.all([
      this.telephony.sendSms(familyPhone, verificationSms({ codeWord, bloodGroup: slots.bloodGroup, hospital: slots.hospital, role: "family" })),
      this.telephony.sendSms(winner.phone, verificationSms({ codeWord, bloodGroup: slots.bloodGroup, hospital: slots.hospital, role: "donor" })),
      ...matches
        .filter((d) => d.id !== winner.id)
        .map((d) => this.telephony.sendSms(d.phone, "RaktRelay: ek donor mil gaya hai, aapko aane ki zaroorat nahi. Dhanyavaad!")),
    ]);

    const timeToMatchMs = Date.now() - startedAt;
    this.emit("matched", { requestId: request.id, donorId: winner.id, timeToMatchMs });
    this.emit("task_completed", { requestId: request.id });
    request.transition("COMPLETED");
    return { request, matched: winner, codeWord, roomName, timeToMatchMs };
  }

  race(request, matches) {
    return new Promise((resolve) => {
      let settled = false;
      let pending = matches.length;
      const finish = (winner) => {
        if (!settled) { settled = true; clearTimeout(timer); resolve(winner); }
      };
      const timer = setTimeout(() => finish(null), this.raceTimeoutMs);
      if (timer.unref) timer.unref();

      for (const donor of matches) {
        const onResult = (d, answer) => {
          this.emit("donor_result", { requestId: request.id, donorId: d.id, answer });
          if (answer === "accept" && request.acceptDonor(d)) {
            finish(d); // first accept wins; later accepts are stood down by state machine
          } else if (--pending === 0) {
            finish(null);
          }
        };
        Promise.resolve(this.telephony.callDonor(donor, request, onResult)).catch(() => onResult(donor, "no_answer"));
      }
    });
  }

  // Webhook entry point for real Twilio donor calls (Gather digit).
  handleDonorDigit(requestId, donorId, digit) {
    const request = this.active.get(requestId);
    if (!request) return { ok: false, reason: "unknown_request" };
    const donor = this.donors.find((d) => d.id === donorId);
    if (digit === "1" && donor && request.acceptDonor(donor)) {
      this.emit("matched", { requestId, donorId });
      return { ok: true, winner: true };
    }
    return { ok: true, winner: false };
  }
}

module.exports = { Dispatcher, SimulatedTelephony, TwilioTelephony, donorCallTwiml, conferenceTwiml, DONOR_PROMPT };

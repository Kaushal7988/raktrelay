// Twilio Conversation Relay session handler.
//
// Protocol (Twilio docs, voice/conversationrelay/websocket-messages):
//   Twilio -> us : setup {callSid, from, to}, prompt {voicePrompt, lang, last},
//                  interrupt {utteranceUntilInterrupt}, dtmf {digit}, error
//   us -> Twilio : text {token, last, lang}, language {ttsLanguage,
//                  transcriptionLanguage}, end {handoffData}
//
// This class is transport-agnostic: pass any `send(object)` function.
// server.js wires it to a real WebSocket; tests drive it directly, so the
// whole call flow is verifiable before Twilio credit / a number exists.

const { extractSlots, missingSlots, nextPrompt } = require("./intake");
const { findDonors } = require("./matching");
const { NO_PAYMENT_SCRIPT } = require("./verification");
const { SessionStore } = require("./session");
const { scoreCall } = require("./scorecard");

const LANG_TAG = { en: "en-IN", hi: "hi-IN" };
const YES = /\b(yes|yeah|correct|haan|han|sahi|theek|thik|bilkul)\b/i;
const NO = /\b(no|nahi|nahin|galat|wrong)\b/i;

const WELCOME = {
  en: "Hello, this is RaktRelay. Tell me the blood group, how many units, and which hospital. Hindi mein bhi bol sakte hain.",
  hi: "Namaste, main RaktRelay hoon. Blood group, kitne unit, aur kis hospital mein chahiye, bataiye.",
};

class RelaySession {
  constructor({ send, sessions = new SessionStore(), donors = [], llm = null, onEvent = () => {} }) {
    if (typeof send !== "function") throw new Error("RelaySession needs a send() function");
    this.send = send;
    this.sessions = sessions;
    this.donors = donors;
    this.llm = llm;
    this.onEvent = onEvent;
    this.events = [];
    this.language = "en";
    this.phone = null;
    this.callSid = null;
    this.awaitingConfirm = false;
    this.confirmed = false;
  }

  record(event) {
    this.events.push(event);
    this.onEvent(event);
  }

  speak(token, { last = true } = {}) {
    this.send({ type: "text", token, last, lang: LANG_TAG[this.language], interruptible: true });
  }

  switchLanguage(lang) {
    if (lang === this.language) return;
    this.language = lang;
    this.record({ type: "language_switch", to: lang });
    this.send({
      type: "language",
      ttsLanguage: LANG_TAG[lang],
      transcriptionLanguage: LANG_TAG[lang],
      hints: "blood group,O negative,A positive,B positive,AB positive,hospital,unit,chahiye,khoon,aspataal",
    });
  }

  slots() {
    return this.phone ? this.sessions.getOrCreate(this.phone).slots : {};
  }

  async handle(raw) {
    let msg;
    try {
      msg = typeof raw === "string" ? JSON.parse(raw) : raw;
    } catch {
      return; // unparseable frame: never crash a live call
    }
    switch (msg.type) {
      case "setup": return this.onSetup(msg);
      case "prompt": return this.onPrompt(msg);
      case "interrupt":
        this.record({ type: "interruption", handled: true, heard: msg.utteranceUntilInterrupt || "" });
        return;
      case "dtmf": return this.onDtmf(msg.digit);
      case "error":
        this.record({ type: "relay_error", description: msg.description || "" });
        return;
      default:
        return; // info / unknown: ignore, Twilio closes after repeated junk we send, not receive
    }
  }

  onSetup(msg) {
    this.callSid = msg.callSid || null;
    this.phone = msg.from || "unknown";
    const existing = this.sessions.byPhone.get(this.phone);
    const resumed = existing && Object.keys(existing.slots).length > 0;
    this.sessions.getOrCreate(this.phone);
    if (resumed) {
      this.language = existing.slots.language === "hi" ? "hi" : "en";
      this.record({ type: "call_recovered" });
      this.speak(this.sessions.resumeGreeting(this.phone));
      if (!missingSlots(existing.slots).length) this.awaitingConfirm = true;
    } else {
      this.speak(WELCOME.en);
    }
  }

  async onPrompt(msg) {
    if (msg.last === false) return; // partial transcript, wait for the full turn
    const started = Date.now();
    const text = (msg.voicePrompt || "").trim();
    if (!text) return;

    const extracted = extractSlots(text);
    const lang = (msg.lang || "").startsWith("hi") || extracted.language === "hi" ? "hi" : "en";
    this.switchLanguage(lang);
    if (this.phone) this.sessions.update(this.phone, { slots: { ...extracted, language: lang } });

    let reply;
    if (this.awaitingConfirm && YES.test(text) && !NO.test(text)) {
      reply = this.onConfirmed();
    } else if (this.awaitingConfirm && NO.test(text)) {
      this.awaitingConfirm = false;
      reply = lang === "hi"
        ? "Theek hai, dobara bataiye: blood group, kitne unit, aur hospital ka naam."
        : "No problem. Please tell me again: blood group, how many units, and the hospital name.";
    } else if (!missingSlots(this.slots()).length) {
      this.awaitingConfirm = true;
      reply = nextPrompt({ ...this.slots(), language: lang });
    } else if (this.llm && !extracted.bloodGroup && /\?|\b(kya|kyun|kaise|what|why|how|price|paise|charge)\b/i.test(text)) {
      reply = (await this.llm.reply({ user: text, language: lang })) || nextPrompt({ ...this.slots(), language: lang });
    } else {
      reply = nextPrompt({ ...this.slots(), language: lang });
    }

    this.record({ type: "response", latencyMs: Date.now() - started });
    this.speak(reply);
  }

  onConfirmed() {
    this.awaitingConfirm = false;
    this.confirmed = true;
    const slots = this.slots();
    if (this.phone) this.sessions.update(this.phone, { status: "SEARCHING" });
    const matches = this.donors.length ? findDonors(this.donors, slots, { limit: 3 }) : [];
    const lang = this.language;
    if (!matches.length) {
      return lang === "hi"
        ? `Main ${slots.hospital} ke paas ${slots.bloodGroup} donors dhoondh raha hoon aur radius badha raha hoon. ${NO_PAYMENT_SCRIPT.hi}`
        : `I am searching for ${slots.bloodGroup} donors near ${slots.hospital} and widening the radius. ${NO_PAYMENT_SCRIPT.en}`;
    }
    this.record({ type: "donors_ringing", count: matches.length });
    return lang === "hi"
      ? `Mil gaye. ${matches.length} matching donors ko ek saath call kar raha hoon, jo pehle haan bolega use aapse jod dunga. ${NO_PAYMENT_SCRIPT.hi}`
      : `Found them. I am calling ${matches.length} matching donors at the same time; the first to accept will be connected to you. ${NO_PAYMENT_SCRIPT.en}`;
  }

  onDtmf(digit) {
    if (!this.awaitingConfirm) return;
    if (digit === "1") this.speak(this.onConfirmed());
    else if (digit === "2") {
      this.awaitingConfirm = false;
      this.speak(this.language === "hi" ? "Theek hai, dobara bataiye." : "No problem, please tell me again.");
    }
  }

  // Socket closed. If the request never confirmed, that is a dropped call:
  // the session stays in the store so the callback resumes with memory.
  close() {
    if (!this.confirmed && this.phone) this.record({ type: "call_dropped" });
    return scoreCall(this.events);
  }
}

module.exports = { RelaySession, WELCOME };

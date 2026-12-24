// Cross-channel session memory + call-drop resurrection.
// A stressed caller who disconnects mid-intake gets called back within
// seconds and the conversation resumes exactly where it stopped.
// The same session continues over SMS/WhatsApp and is remembered if the
// caller phones again the next day.

class SessionStore {
  constructor() {
    this.byPhone = new Map();
  }

  getOrCreate(phone) {
    if (!this.byPhone.has(phone)) {
      this.byPhone.set(phone, {
        phone,
        slots: {},
        status: "INTAKE",
        channel: "voice",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        history: [],
      });
    }
    return this.byPhone.get(phone);
  }

  update(phone, patch) {
    const session = this.getOrCreate(phone);
    Object.assign(session.slots, patch.slots || {});
    if (patch.status) session.status = patch.status;
    if (patch.channel) session.channel = patch.channel;
    session.updatedAt = new Date().toISOString();
    session.history.push({ at: session.updatedAt, ...patch });
    return session;
  }

  // What the agent says when it calls back after a dropped call.
  resumeGreeting(phone) {
    const s = this.byPhone.get(phone);
    if (!s) return null;
    const lang = s.slots.language === "hi" ? "hi" : "en";
    const { bloodGroup, units, hospital } = s.slots;
    if (bloodGroup && hospital) {
      return lang === "hi"
        ? `Namaste, main RaktRelay se wapas call kar raha hoon. Hum ${hospital} ke liye ${bloodGroup} ke ${units || ""} unit ki baat kar rahe the. Wahi se aage badhein?`
        : `Hello, this is RaktRelay calling back. We were arranging ${units || ""} unit of ${bloodGroup} for ${hospital}. Shall we continue from there?`;
    }
    return lang === "hi"
      ? "Namaste, main RaktRelay se wapas call kar raha hoon. Aapki call kat gayi thi, hum wahi se aage badhte hain."
      : "Hello, this is RaktRelay calling back. Your call got disconnected, let us continue from where we left off.";
  }
}

module.exports = { SessionStore };

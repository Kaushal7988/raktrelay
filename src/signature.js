// Twilio webhook signature validation (X-Twilio-Signature).
// Twilio signs: HMAC-SHA1(authToken, url + sorted POST params concatenated).
// Rejecting unsigned webhooks stops strangers from triggering donor calls
// or draining the promo credit — the anti-fraud step Twilio's own
// resources page warns about.

const crypto = require("crypto");

function expectedSignature(authToken, url, params = {}) {
  const data = url + Object.keys(params).sort().map((k) => k + params[k]).join("");
  return crypto.createHmac("sha1", authToken).update(Buffer.from(data, "utf-8")).digest("base64");
}

function isValidTwilioRequest({ authToken, url, params = {}, signature }) {
  if (!authToken) return true; // simulation mode: nothing to validate against
  if (!signature) return false;
  const expected = expectedSignature(authToken, url, params);
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

module.exports = { expectedSignature, isValidTwilioRequest };

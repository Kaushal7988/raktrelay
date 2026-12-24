const { test } = require("node:test");
const assert = require("node:assert");
const { expectedSignature, isValidTwilioRequest } = require("../src/signature");

test("valid Twilio signature passes, tampered fails", () => {
  const url = "https://example.com/donor-response?requestId=req-1&donorId=d1";
  const params = { Digits: "1", CallSid: "CA123" };
  const signature = expectedSignature("secret-token", url, params);
  assert.strictEqual(isValidTwilioRequest({ authToken: "secret-token", url, params, signature }), true);
  assert.strictEqual(isValidTwilioRequest({ authToken: "secret-token", url, params: { Digits: "2" }, signature }), false);
  assert.strictEqual(isValidTwilioRequest({ authToken: "secret-token", url, params, signature: undefined }), false);
  assert.strictEqual(isValidTwilioRequest({ authToken: undefined, url, params, signature: undefined }), true);
});

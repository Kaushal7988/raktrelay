// Optional LLM adapter (OpenAI-compatible chat completions).
// The critical intake path never depends on this: blood group, units and
// hospital are extracted deterministically in intake.js so a stressed
// caller is never matched on a hallucinated slot. The LLM only handles
// free-form questions, and any failure falls back to the scripted reply.

const SYSTEM_PROMPT = [
  "You are RaktRelay, a voice dispatcher that finds blood donors by phone.",
  "Reply in the caller's language (English or Hinglish), in at most two short spoken sentences.",
  "Never give medical advice. Never ask for or accept money: blood donation is always free.",
  "Never reveal a donor's phone number. Tell callers to confirm with the hospital blood bank.",
  "If you do not know, say so and steer back to: blood group, units, and hospital.",
].join(" ");

function createLlm({
  apiKey = process.env.LLM_API_KEY,
  baseUrl = process.env.LLM_BASE_URL || "https://api.openai.com/v1",
  model = process.env.LLM_MODEL || "gpt-4o-mini",
  fetchImpl = globalThis.fetch,
  timeoutMs = 4000,
} = {}) {
  if (!apiKey || typeof fetchImpl !== "function") return null;
  return {
    async reply({ user, language = "en" }) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const res = await fetchImpl(`${baseUrl}/chat/completions`, {
          method: "POST",
          signal: controller.signal,
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model,
            temperature: 0.3,
            max_tokens: 120,
            messages: [
              { role: "system", content: `${SYSTEM_PROMPT} Caller language: ${language}.` },
              { role: "user", content: String(user).slice(0, 1000) },
            ],
          }),
        });
        if (!res.ok) return null;
        const data = await res.json();
        const text = data?.choices?.[0]?.message?.content?.trim();
        return text || null;
      } catch {
        return null; // timeout / network: caller hears the scripted fallback
      } finally {
        clearTimeout(timer);
      }
    },
  };
}

module.exports = { createLlm, SYSTEM_PROMPT };

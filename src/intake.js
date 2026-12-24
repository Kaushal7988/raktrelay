// Slot extraction for English / Hindi / Hinglish blood-request calls.
// Deterministic first pass: the LLM handles free-form conversation, but
// critical slots (blood group, units) are cross-checked here so a stressed
// caller is never matched on a hallucinated blood group.
//
// Built for how speech recognition actually delivers callers (see
// eval/simulated-callers.js, 50 simulated callers):
//  - lowercase transcripts ("city hospital mein", not "City Hospital")
//  - spoken letter names ("bee positive", "a b positive", "oh minus")
//  - Devanagari Hindi from Hindi transcription
//  - self-corrections ("a positive nahi, b positive chahiye") — the
//    negated group must never be the one matched

// Devanagari -> Roman for the vocabulary a blood request uses. Longest
// keys first so एबी (AB) wins over ए (A).
const DEVANAGARI = {
  "एबी": "ab", "नेगेटिव": "negative", "पॉजिटिव": "positive",
  "हॉस्पिटल": "hospital", "अस्पताल": "hospital", "क्लीनिक": "clinic",
  "मेडिकल": "medical", "कॉलेज": "college", "सफदरजंग": "safdarjung",
  "फोर्टिस": "fortis", "अपोलो": "apollo", "सिविल": "civil",
  "सिटी": "city", "मैक्स": "max", "जिला": "district", "एम्स": "aiims",
  "दिल्ली": "delhi", "जनरल": "general", "चाहिए": "chahiye",
  "मुझे": "mujhe", "हमें": "hamein", "मेरी": "meri", "मेरा": "mera",
  "माँ": "maa", "खून": "khoon", "यूनिट": "unit", "बोतल": "bottle",
  "जल्दी": "jaldi", "कृपया": "kripya", "मदद": "madad", "नहीं": "nahi",
  "बहुत": "bahut", "ज़रूरत": "zaroorat", "जरूरत": "zaroorat",
  "एक": "ek", "दो": "do", "तीन": "teen", "चार": "char",
  "पाँच": "paanch", "पांच": "paanch", "छह": "chhe", "छे": "chhe",
  "ओ": "o", "ए": "a", "बी": "b", "को": "ko", "के": "ke", "का": "ka",
  "की": "ki", "में": "mein", "है": "hai", "भाई": "bhai",
};

function normalize(text) {
  let out = String(text || "").replace(/[०-९]/g, (d) => "०१२३४५६७८९".indexOf(d));
  for (const [dev, roman] of Object.entries(DEVANAGARI)) {
    out = out.split(dev).join(` ${roman} `);
  }
  return out.replace(/\s+/g, " ").trim();
}

const LETTER = { o: "O", oh: "O", zero: "O", a: "A", ei: "A", b: "B", bee: "B", ab: "AB" };
const SIGN = "(negative|neg|minus|positive|pos|plus|\\+ve|-ve|\\+|-)";
// "a b positive" and "ab positive" must be tried as AB, never as B.
const GROUP_RE = new RegExp(
  `\\b(a\\s*b|ab|o|oh|zero|a|ei|b|bee)\\s*${SIGN}\\b`, "gi");

function groupMentions(text) {
  const mentions = [];
  for (const m of text.matchAll(GROUP_RE)) {
    const letter = LETTER[m[1].toLowerCase().replace(/\s+/g, "")];
    const negative = /^(negative|neg|minus|-)/i.test(m[2]);
    const end = m.index + m[0].length;
    // A caller correcting themselves negates one mention:
    // "a positive nahi, b positive" / "not a negative, a positive".
    // Hindi negation follows the group ("o negative nahi, o positive"),
    // English negation precedes it ("not a negative, a positive").
    const negated =
      /^\s*(nahi|nahin|not)\b/i.test(text.slice(end, end + 12)) ||
      /\bnot\s+$/i.test(text.slice(Math.max(0, m.index - 12), m.index));
    mentions.push({ group: letter + (negative ? "-" : "+"), start: m.index, end, negated });
  }
  // Drop mentions contained in a longer one ("b positive" inside "a b positive").
  return mentions.filter((m) => !mentions.some(
    (o) => o !== m && o.start <= m.start && o.end >= m.end && (o.end - o.start) > (m.end - m.start)));
}

const NUMBER_WORDS = {
  ek: 1, one: 1, do: 2, two: 2, teen: 3, three: 3, char: 4, chaar: 4,
  four: 4, paanch: 5, panch: 5, five: 5, chhe: 6, six: 6,
};
const NUM = `(\\d+|${Object.keys(NUMBER_WORDS).join("|")})`;

function extractUnits(text) {
  const lower = text.toLowerCase();
  const m =
    lower.match(new RegExp(`\\b${NUM}\\s*(?:units?|bottles?)\\b`)) ||
    // Reversed: "units 3", "unit teen", "unit: 2"
    lower.match(new RegExp(`\\b(?:units?|bottles?)\\s*(?:hai|is|:|=)?\\s*${NUM}\\b`));
  if (!m) return undefined;
  return /^\d+$/.test(m[1]) ? parseInt(m[1], 10) : NUMBER_WORDS[m[1]];
}

// Words that can sit before "hospital" without being part of its name.
const NOT_NAME = new Set((
  "mein par at in for ke ka ki ko hai is the a an chahiye need needs needed " +
  "arrange kar do unit units bottle bottles bhai bhaiya mujhe hamein please " +
  "urgent jaldi admitted bharti operation kal meri mera maa papa khoon blood " +
  "group positive negative o a b ab ek teen char chaar paanch chhe one two " +
  "three four five six intezaam karo madad kripya bahut sakht zaroorat " +
  "hospital aspataal clinic"
).split(" "));

function title(word) {
  return word === "aiims" ? "AIIMS" : word[0].toUpperCase() + word.slice(1);
}

function extractHospital(text) {
  const tokens = text.toLowerCase().match(/[a-z][a-z'-]*|\d+/g) || [];
  // AIIMS is a hospital name on its own, optionally with its city.
  const aiims = tokens.indexOf("aiims");
  if (aiims !== -1) {
    const city = tokens[aiims + 1];
    return city && !NOT_NAME.has(city) ? `AIIMS ${title(city)}` : "AIIMS";
  }
  for (let i = 0; i < tokens.length; i++) {
    let suffix = null;
    let nameEnd = i;
    if (tokens[i] === "hospital" || tokens[i] === "aspataal" || tokens[i] === "clinic") {
      suffix = tokens[i] === "clinic" ? "Clinic" : "Hospital";
    } else if (tokens[i] === "college" && tokens[i - 1] === "medical") {
      suffix = "Medical College";
      nameEnd = i - 1;
    }
    if (!suffix) continue;
    const name = [];
    for (let j = nameEnd - 1; j >= 0 && name.length < 3; j--) {
      if (NOT_NAME.has(tokens[j]) || /^\d+$/.test(tokens[j])) break;
      name.unshift(tokens[j]);
    }
    // An unnamed "hospital" ("aspataal mein bharti hai") is not a slot:
    // keep looking, and ask the caller if no named hospital appears.
    if (name.length) return [...name.map(title), suffix].join(" ");
  }
  return undefined;
}

function detectLanguage(text) {
  if (/[ऀ-ॿ]/.test(text)) return "hi";
  const hindi = /\b(chahiye|hai|mera|meri|bhai|bhaiya|jaldi|kripya|madad|khoon|aspataal|mujhe|hamein|nahi|maa|papa|intezaam|zaroorat|mein)\b/i;
  return hindi.test(text) ? "hi" : "en";
}

function extractSlots(rawText) {
  const text = normalize(rawText);
  const slots = {};
  // First non-negated group wins; if every mention was negated, ask again
  // rather than guess a blood group.
  const mention = groupMentions(text).find((m) => !m.negated);
  if (mention) slots.bloodGroup = mention.group;
  const units = extractUnits(text);
  if (units !== undefined) slots.units = units;
  const hospital = extractHospital(text);
  if (hospital) slots.hospital = hospital;
  if (/\b(urgent|emergency|jaldi|turant|abhi|critical|serious|hurry|immediately|asap)\b/i.test(text)) {
    slots.urgency = "high";
  }
  slots.language = detectLanguage(rawText);
  return slots;
}

const REQUIRED = ["bloodGroup", "units", "hospital"];

function missingSlots(slots) {
  return REQUIRED.filter((key) => slots[key] === undefined || slots[key] === "");
}

const PROMPTS = {
  en: {
    bloodGroup: "Which blood group do you need?",
    units: "How many units are needed?",
    hospital: "Which hospital should the donor come to?",
    confirm: (s) => `Let me confirm: ${s.units} unit${s.units > 1 ? "s" : ""} of ${s.bloodGroup} at ${s.hospital}. Is that correct?`,
  },
  hi: {
    bloodGroup: "Kaunsa blood group chahiye?",
    units: "Kitne unit chahiye?",
    hospital: "Donor ko kis hospital aana hai?",
    confirm: (s) => `Confirm kar deta hoon: ${s.hospital} mein ${s.bloodGroup} ke ${s.units} unit chahiye. Sahi hai?`,
  },
};

function nextPrompt(slots) {
  const lang = slots.language === "hi" ? "hi" : "en";
  const missing = missingSlots(slots);
  if (missing.length) return PROMPTS[lang][missing[0]];
  return PROMPTS[lang].confirm(slots);
}

module.exports = { extractSlots, missingSlots, nextPrompt, detectLanguage, normalize };

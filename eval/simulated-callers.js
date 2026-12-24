// 50 simulated callers for the RaktRelay eval harness.
//
// These are written the way speech recognition actually delivers a stressed
// caller: lowercase transcripts, Hinglish, Devanagari Hindi, spoken letter
// names ("bee positive", "a b positive"), self-corrections, and partial
// information. Critical slots (blood group, units) must never be guessed
// wrong — a wrong group is worse than asking again.
//
// expect: only the slots listed are checked; `missing` lists slots that
// must NOT be filled from that utterance.

const CALLERS = [
  // --- English (10) ---
  { cat: "english", say: "We need 2 units of O negative at City Hospital, please hurry",
    expect: { bloodGroup: "O-", units: 2, hospital: "City Hospital", language: "en", urgency: "high" } },
  { cat: "english", say: "I need one unit of A positive at Apollo Hospital",
    expect: { bloodGroup: "A+", units: 1, hospital: "Apollo Hospital", language: "en" } },
  { cat: "english", say: "My father needs 3 units of B negative blood at District Hospital",
    expect: { bloodGroup: "B-", units: 3, hospital: "District Hospital", language: "en" } },
  { cat: "english", say: "urgent, AB positive, 4 units, Max Hospital",
    expect: { bloodGroup: "AB+", units: 4, hospital: "Max Hospital", urgency: "high" } },
  { cat: "english", say: "We are at AIIMS Delhi and need 2 units of O positive",
    expect: { bloodGroup: "O+", units: 2, hospital: "AIIMS Delhi", language: "en" } },
  { cat: "english", say: "please arrange five units of A negative for Civil Hospital",
    expect: { bloodGroup: "A-", units: 5, hospital: "Civil Hospital" } },
  { cat: "english", say: "blood group is B positive, units 3, hospital is Apollo Hospital",
    expect: { bloodGroup: "B+", units: 3, hospital: "Apollo Hospital" } },
  { cat: "english", say: "need 1 unit AB negative at Safdarjung Hospital, it is critical",
    expect: { bloodGroup: "AB-", units: 1, hospital: "Safdarjung Hospital", urgency: "high" } },
  { cat: "english", say: "two bottles of O negative blood needed at City Hospital",
    expect: { bloodGroup: "O-", units: 2, hospital: "City Hospital" } },
  { cat: "english", say: "My sister is admitted in Fortis Hospital, she needs 6 units of A positive",
    expect: { bloodGroup: "A+", units: 6, hospital: "Fortis Hospital" } },

  // --- Hinglish, lowercase ASR style (15) ---
  { cat: "hinglish", say: "bhaiya jaldi o negative ke do unit chahiye city hospital mein",
    expect: { bloodGroup: "O-", units: 2, hospital: "City Hospital", language: "hi", urgency: "high" } },
  { cat: "hinglish", say: "meri maa ko a negative khoon chahiye do unit safdarjung hospital mein",
    expect: { bloodGroup: "A-", units: 2, hospital: "Safdarjung Hospital", language: "hi" } },
  { cat: "hinglish", say: "hamein ab negative chahiye 4 unit max hospital mein",
    expect: { bloodGroup: "AB-", units: 4, hospital: "Max Hospital", language: "hi" } },
  { cat: "hinglish", say: "b positive ke teen unit chahiye district hospital par",
    expect: { bloodGroup: "B+", units: 3, hospital: "District Hospital", language: "hi" } },
  { cat: "hinglish", say: "o positive ka ek unit chahiye civil hospital mein",
    expect: { bloodGroup: "O+", units: 1, hospital: "Civil Hospital", language: "hi" } },
  { cat: "hinglish", say: "mujhe a positive ke paanch unit chahiye apollo hospital mein bahut urgent hai",
    expect: { bloodGroup: "A+", units: 5, hospital: "Apollo Hospital", language: "hi", urgency: "high" } },
  { cat: "hinglish", say: "b negative khoon chahiye 2 bottle fortis hospital mein",
    expect: { bloodGroup: "B-", units: 2, hospital: "Fortis Hospital", language: "hi" } },
  { cat: "hinglish", say: "ab positive ke chhe unit chahiye aiims mein",
    expect: { bloodGroup: "AB+", units: 6, language: "hi" } },
  { cat: "hinglish", say: "kripya o negative ke 3 unit ka intezaam karo city hospital ke liye",
    expect: { bloodGroup: "O-", units: 3, hospital: "City Hospital", language: "hi" } },
  { cat: "hinglish", say: "mere papa ka operation hai kal, a negative ke do unit chahiye max hospital mein",
    expect: { bloodGroup: "A-", units: 2, hospital: "Max Hospital", language: "hi" } },
  { cat: "hinglish", say: "madad karo, b positive ke chaar unit chahiye civil hospital mein",
    expect: { bloodGroup: "B+", units: 4, hospital: "Civil Hospital", language: "hi" } },
  { cat: "hinglish", say: "o negative chahiye, unit teen, hospital city hospital hai",
    expect: { bloodGroup: "O-", units: 3, hospital: "City Hospital", language: "hi" } },
  { cat: "hinglish", say: "aspataal mein bharti hai, ab negative ke 2 unit chahiye jaldi",
    expect: { bloodGroup: "AB-", units: 2, language: "hi", urgency: "high" } },
  { cat: "hinglish", say: "a positive khoon ki sakht zaroorat hai, ek unit, district hospital",
    expect: { bloodGroup: "A+", units: 1, hospital: "District Hospital", language: "hi" } },
  { cat: "hinglish", say: "bhai o positive ke do unit arrange kar do apollo hospital mein",
    expect: { bloodGroup: "O+", units: 2, hospital: "Apollo Hospital", language: "hi" } },

  // --- ASR letter-name variants (10) ---
  { cat: "asr-variants", say: "bee positive, teen bottle khoon, district hospital par",
    expect: { bloodGroup: "B+", units: 3, hospital: "District Hospital", language: "hi" } },
  { cat: "asr-variants", say: "oh minus ke ek unit, civil hospital mein jaldi",
    expect: { bloodGroup: "O-", units: 1, hospital: "Civil Hospital", language: "hi" } },
  { cat: "asr-variants", say: "a b positive ke 2 unit chahiye, aiims delhi mein",
    expect: { bloodGroup: "AB+", units: 2, hospital: "AIIMS Delhi", language: "hi" } },
  { cat: "asr-variants", say: "ei negative ke do unit chahiye city hospital mein",
    expect: { bloodGroup: "A-", units: 2, hospital: "City Hospital", language: "hi" } },
  { cat: "asr-variants", say: "zero negative blood, two units, city hospital",
    expect: { bloodGroup: "O-", units: 2, hospital: "City Hospital" } },
  { cat: "asr-variants", say: "o plus ve ke do unit chahiye max hospital mein",
    expect: { bloodGroup: "O+", units: 2, hospital: "Max Hospital", language: "hi" } },
  { cat: "asr-variants", say: "b plus ke teen unit, fortis hospital",
    expect: { bloodGroup: "B+", units: 3, hospital: "Fortis Hospital" } },
  { cat: "asr-variants", say: "a b minus, one unit, apollo hospital please",
    expect: { bloodGroup: "AB-", units: 1, hospital: "Apollo Hospital" } },
  { cat: "asr-variants", say: "oh positive ke chaar unit chahiye safdarjung hospital mein",
    expect: { bloodGroup: "O+", units: 4, hospital: "Safdarjung Hospital", language: "hi" } },
  { cat: "asr-variants", say: "bee minus khoon chahiye do unit city hospital mein",
    expect: { bloodGroup: "B-", units: 2, hospital: "City Hospital", language: "hi" } },

  // --- Devanagari Hindi (5) ---
  { cat: "devanagari", say: "मुझे ओ नेगेटिव के दो यूनिट चाहिए, सिटी हॉस्पिटल में",
    expect: { bloodGroup: "O-", units: 2, hospital: "City Hospital", language: "hi" } },
  { cat: "devanagari", say: "मेरी माँ को ए पॉजिटिव खून चाहिए, तीन यूनिट, अपोलो हॉस्पिटल में",
    expect: { bloodGroup: "A+", units: 3, hospital: "Apollo Hospital", language: "hi" } },
  { cat: "devanagari", say: "जल्दी बी नेगेटिव के चार यूनिट चाहिए सिविल अस्पताल में",
    expect: { bloodGroup: "B-", units: 4, hospital: "Civil Hospital", language: "hi", urgency: "high" } },
  { cat: "devanagari", say: "हमें एबी पॉजिटिव के २ यूनिट चाहिए मैक्स हॉस्पिटल में",
    expect: { bloodGroup: "AB+", units: 2, hospital: "Max Hospital", language: "hi" } },
  { cat: "devanagari", say: "ओ पॉजिटिव का एक यूनिट चाहिए जिला अस्पताल में",
    expect: { bloodGroup: "O+", units: 1, language: "hi" } },

  // --- Self-corrections: the negated group must never win (5) ---
  { cat: "corrections", say: "a positive nahi, b positive chahiye, 2 unit, city hospital mein",
    expect: { bloodGroup: "B+", units: 2, hospital: "City Hospital", language: "hi" } },
  { cat: "corrections", say: "o positive nahi hai, o negative chahiye do unit max hospital mein",
    expect: { bloodGroup: "O-", units: 2, hospital: "Max Hospital", language: "hi" } },
  { cat: "corrections", say: "sorry, not a negative, a positive, three units at apollo hospital",
    expect: { bloodGroup: "A+", units: 3, hospital: "Apollo Hospital" } },
  { cat: "corrections", say: "b negative nahi, ab negative ke teen unit chahiye civil hospital mein",
    expect: { bloodGroup: "AB-", units: 3, hospital: "Civil Hospital", language: "hi" } },
  { cat: "corrections", say: "galat bola, o negative nahi o positive ke ek unit chahiye fortis hospital mein",
    expect: { bloodGroup: "O+", units: 1, hospital: "Fortis Hospital", language: "hi" } },

  // --- Partial / edge: ask, never guess (5) ---
  { cat: "partial", say: "bhaiya khoon chahiye jaldi",
    expect: { language: "hi", urgency: "high" }, missing: ["bloodGroup", "units", "hospital"] },
  { cat: "partial", say: "o negative chahiye",
    expect: { bloodGroup: "O-" }, missing: ["units", "hospital"] },
  { cat: "partial", say: "do unit chahiye city hospital mein",
    expect: { units: 2, hospital: "City Hospital", language: "hi" }, missing: ["bloodGroup"] },
  { cat: "partial", say: "we need blood at city hospital",
    expect: { hospital: "City Hospital", language: "en" }, missing: ["bloodGroup", "units"] },
  { cat: "partial", say: "a positive ke teen unit",
    expect: { bloodGroup: "A+", units: 3 }, missing: ["hospital"] },
];

module.exports = { CALLERS };

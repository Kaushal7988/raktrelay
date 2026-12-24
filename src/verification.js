// Anti-scam verified matching.
// Blood-donation scams ask desperate families for money. RaktRelay's rules:
//  1. Donation is always free. The agent says so on every call, both sides.
//  2. Family and donor each receive the same code word by SMS; they verify
//     each other with it before meeting. A scammer outside the system
//     cannot know the word.
//  3. Phone numbers stay masked until both sides consent to the bridge.

const WORDS = [
  "neem", "peepal", "suraj", "chand", "nadi", "pahad", "baarish", "hawa",
  "diya", "deepak", "kamal", "gulab", "aam", "imli", "sagar", "kinara",
];

function generateCodeWord(random = Math.random) {
  const a = WORDS[Math.floor(random() * WORDS.length)];
  let b = WORDS[Math.floor(random() * WORDS.length)];
  if (b === a) b = WORDS[(WORDS.indexOf(a) + 1) % WORDS.length];
  return `${a}-${b}`;
}

function verificationSms({ codeWord, bloodGroup, hospital, role }) {
  const who = role === "donor" ? "family" : "donor";
  return (
    `RaktRelay: ${bloodGroup} match confirmed for ${hospital}. ` +
    `Your code word is "${codeWord}". Ask the ${who} for this word before meeting. ` +
    `Blood donation is FREE - never pay anyone. If someone asks for money, it is a scam.`
  );
}

const NO_PAYMENT_SCRIPT = {
  en: "One important thing: blood donation through RaktRelay is always free. Never pay anyone who asks for money.",
  hi: "Ek zaroori baat: RaktRelay se blood donation hamesha free hai. Agar koi paise maange, woh scam hai, mat dena.",
};

module.exports = { generateCodeWord, verificationSms, NO_PAYMENT_SCRIPT };

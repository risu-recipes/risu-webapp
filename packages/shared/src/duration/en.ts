import type { DurationLanguage } from "./durationLanguage";

const small = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
};
const tens = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
/** "twenty-five" and "twenty five" */
const combined = Object.fromEntries(
  Object.entries(tens).flatMap(([ten, value]) =>
    Object.entries(small)
      .filter(([, one]) => one < 10)
      .flatMap(([word, one]) => [[`${ten}-${word}`, value + one], [`${ten} ${word}`, value + one]])
  )
);

export const en: DurationLanguage = {
  code: "en",
  units: {
    second: ["seconds", "second"],
    minute: ["minutes", "minute"],
    hour: ["hours", "hour"],
  },
  abbreviations: {
    second: ["secs", "sec", "s"],
    minute: ["mins", "min"],
    hour: ["hrs", "hr", "h"],
  },
  numbers: { ...small, ...tens, ...combined },
  notAfter: ["hundred", "hundred and", "thousand", "thousand and"],
  articles: ["a", "an"],
  articleUnits: ["minute", "hour"],
  fractions: [
    { phrase: String.raw`half\s+an?`, value: 0.5 },
    { phrase: String.raw`an?\s+half`, value: 0.5 },
    // "another half hour", but not the end of "one and half hours"
    { phrase: String.raw`(?<!\b(?:and|a)[\s-]+)half`, value: 0.5 },
    { phrase: String.raw`(?:an?\s+)?quarter\s+of\s+an?`, value: 0.25 },
    { phrase: String.raw`three\s+quarters\s+of\s+an?`, value: 0.75 },
  ],
  andAHalf: [String.raw`and[\s-]+a[\s-]+half`],
  durationWords: {},
  fillers: ["more", "further", "additional", "extra"],
  rangeWords: ["to", "or"],
  between: [{ before: "between", and: "and" }],
  compoundWords: ["and"],
  afterTime: ["at", "in", "on", "over", "until", "till", "then", "uncovered", "covered", "total"],
  notBefore: ["steak", "steaks", "rice"],
};

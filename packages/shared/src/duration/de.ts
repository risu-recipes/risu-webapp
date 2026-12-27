import type { DurationLanguage } from "./durationLanguage";

const smallNumbers: Record<string, number> = {
  ein: 1,
  zwei: 2,
  drei: 3,
  vier: 4,
  fünf: 5,
  sechs: 6,
  sieben: 7,
  acht: 8,
  neun: 9,
  zehn: 10,
  elf: 11,
  zwölf: 12,
};

/** "eineinhalb", "zweieinhalb" ... "zwölfeinhalb" */
const andAHalfWords = Object.fromEntries(Object.entries(smallNumbers).map(([word, value]) => [`${word}einhalb`, value + 0.5]));

export const de: DurationLanguage = {
  code: "de",
  units: {
    second: ["sekunden", "sekunde"],
    minute: ["minuten", "minute"],
    hour: ["stunden", "stunde"],
  },
  abbreviations: {
    second: ["sek", "s"],
    minute: ["min"],
    hour: ["std", "h"],
  },
  numbers: {
    ...smallNumbers,
    eins: 1,
    ...andAHalfWords,
    anderthalb: 1.5,
    fünfzehn: 15,
    zwanzig: 20,
    dreißig: 30,
    vierzig: 40,
    fünfundvierzig: 45,
    fünfzig: 50,
    sechzig: 60,
  },
  notAfter: [],
  articles: ["ein", "eine", "einer", "einen", "einem"],
  articleUnits: ["second", "minute", "hour"],
  fractions: [
    { phrase: String.raw`(?:eine[rnm]?\s+)?halbe[nr]?`, value: 0.5 },
    { phrase: String.raw`(?:eine[rnm]?\s+)?dreiviertel`, value: 0.75 },
    { phrase: String.raw`(?:eine[rnm]?\s+)?viertel`, value: 0.25 },
  ],
  andAHalf: [String.raw`und\s+eine?\s+halbe[nr]?`],
  durationWords: {
    viertelstunde: 900,
    dreiviertelstunde: 2700,
  },
  fillers: ["weitere", "weiteren", "mehr"],
  rangeWords: ["bis", "oder"],
  between: [{ before: "zwischen", and: "und" }],
  compoundWords: ["und"],
  afterTime: ["bei", "im", "in", "auf", "bis", "lang", "zugedeckt", "abgedeckt", "backen", "braten", "garen", "gehen", "kochen", "köcheln", "ruhen", "schmoren", "ziehen"],
  notBefore: [],
};

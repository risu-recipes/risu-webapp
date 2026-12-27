import type { DurationLanguage, DurationUnit } from "./durationLanguage";
import { FRACTION_CHARS, FRACTION_GLYPHS } from "../units";
import { durationUnits } from "./durationLanguage";
import { durationLanguages } from "./languages";

export interface DurationMatch {
  seconds: number;
  /** Range end, always more than `seconds` */
  maxSeconds?: number;
  start: number;
  end: number;
}

interface Candidate extends DurationMatch {
  /** Smallest unit used in seconds: "1 hour 20 minutes" can join, "20 minutes 1 hour" not */
  unit: number;
}

const fractionClass = `[${FRACTION_CHARS}]`;
const SLASH = String.raw`[\/\u2044]`;
const CLOCK = String.raw`\d{1,3}:[0-5]\d`;
/** "1½", "1-½", "1 1/2", "1-1/2" */
const PART = String.raw`(?:\s*|-)${fractionClass}|(?:\s+\d+|-[1-7])${SLASH}\d+`;
const DIGITS = String.raw`${CLOCK}|\d+(?:[.,]\d+)?(?:${PART})?|\d+${SLASH}\d+|${fractionClass}`;
const NUMERIC = new RegExp(String.raw`^(?:(\d+(?:[.,]\d+)?)(?:(?:\s*|-)(${fractionClass})|(?:\s+|-)(\d+)${SLASH}(\d+))?|(\d+)${SLASH}(\d+)|(${fractionClass}))$`, "u");
/** "1.000" or "1,000" is a thousand, not three decimals */
const THOUSANDS = /^[1-9]\d{0,2}[.,]\d{3}$/;
const DASH = "[-\u2013\u2014]";
/** No word may run into a match; a number only touches a unit, not the rest of another number ("1h30min", "1:30") */
const START = String.raw`(?<![\p{L}\p{N}])`;
const NUMBER_START = String.raw`(?<!\p{N}|\p{N}[.,:\/\u2044])`;
const WORD_END = String.raw`(?![\p{L}\p{N}])`;

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);
/** Longest first, so "fünfzehn" is not read as "fünf" */
const anyOf = (words: string[]) => [...words].sort((a, b) => b.length - a.length).map(escape).join("|");
/** Words of a number may be parted by a line break. Bounded, so long runs of spaces stay fast to search */
const anyNumber = (words: string[]) => anyOf(words).replaceAll(" ", String.raw`\s{1,3}`);
const anyPhrase = (phrases: string[]) => phrases.map((phrase) => `(?:${phrase})`).join("|") || "(?!)";

interface Compiled {
  language: DurationLanguage;
  quantity: RegExp;
  range: RegExp;
  between: RegExp[];
  bareMinutes: RegExp;
  word: RegExp | null;
  fractions: { pattern: RegExp; value: number }[];
  andAHalf: RegExp;
  unitOf: Map<string, DurationUnit>;
}

function compile(language: DurationLanguage): Compiled {
  const unitOf = new Map<string, DurationUnit>();
  for (const unit of Object.keys(durationUnits) as DurationUnit[]) {
    for (const word of [...language.units[unit], ...language.abbreviations[unit]]) unitOf.set(word, unit);
  }
  const words = Object.values(language.units).flat();
  const abbreviations = Object.values(language.abbreviations).flat();
  const andAHalf = anyPhrase(language.andAHalf);
  // An abbreviation may touch the next number ("1h30min")
  const unit = String.raw`(?:(?:${anyOf(words)})${WORD_END}|(?:${anyOf(abbreviations)})(?!\p{L})\.?)`;
  const notAfter = language.notAfter.length > 0 ? String.raw`(?<!${START}(?:${anyNumber(language.notAfter)})[\s-]{1,3})` : "";
  const count = String.raw`(?:${NUMBER_START}(?:${DIGITS})|${START}${notAfter}(?:${anyNumber(Object.keys(language.numbers))})${WORD_END})(?:[\s-]+(?:${andAHalf}))?`;
  const amount = String.raw`(?:${START}(?:${anyPhrase(language.fractions.map(({ phrase }) => phrase))})${WORD_END}|${count}|${START}(?:${anyOf(language.articles)})${WORD_END})`;
  const fillers = language.fillers.length > 0 ? String.raw`(?:\s+(?:${anyOf(language.fillers)}))?` : "";
  // A number may touch its unit ("10min"), a word may not ("a h")
  const gap = String.raw`(?:\s*-\s*|${fillers}\s+|(?<=[\d${FRACTION_CHARS}]))`;
  const unitTail = String.raw`(${unit})(?:\s+(?:${andAHalf}))?`;
  const rangeWords = language.rangeWords.length > 0 ? String.raw`|\s+(?:${anyOf(language.rangeWords)})\s+` : "";
  // "2 h 30" may go on as "30 g butter", so what follows must end the time
  const hourUnit = String.raw`(?:(?:${anyOf(language.units.hour)})${WORD_END}|(?:${anyOf(language.abbreviations.hour)})(?!\p{L})\.?)`;
  const space = String.raw`[^\S\r\n]`;
  const timeEnd = String.raw`(?=${space}*(?:$|[\r\n.,;!?)])${language.afterTime.length > 0 ? String.raw`|${space}+(?:${anyOf(language.afterTime)})${WORD_END}` : ""})`;
  const minutes = String.raw`(?:${space}*([0-5]?\d)m|([0-5]\d)|${space}+([0-5]\d)${timeEnd})`;
  const flags = "dgiu";
  return {
    language,
    quantity: new RegExp(String.raw`(${amount})(${gap})${unitTail}`, flags),
    range: new RegExp(String.raw`(${amount})(?:\s*${DASH}\s*${rangeWords})(${amount})${gap}${unitTail}`, flags),
    between: language.between.map(({ before, and }) =>
      new RegExp(String.raw`${START}${escape(before)}\s+(${amount})\s+${escape(and)}\s+(${amount})${gap}${unitTail}`, flags)
    ),
    bareMinutes: new RegExp(String.raw`${NUMBER_START}(\d{1,2})[\s-]*${hourUnit}${minutes}${WORD_END}(?![.,:\/]\d|\s*${unit})`, flags),
    word: Object.keys(language.durationWords).length > 0 ? new RegExp(String.raw`${START}(?:${anyOf(Object.keys(language.durationWords))})${WORD_END}`, flags) : null,
    fractions: language.fractions.map(({ phrase, value }) => ({ pattern: new RegExp(`^(?:${phrase})$`, "iu"), value })),
    andAHalf: new RegExp(String.raw`[\s-]+(?:${andAHalf})$`, "iu"),
    unitOf,
  };
}

const compiledLanguages = new WeakMap<DurationLanguage, Compiled>();
function compiled(language: DurationLanguage): Compiled {
  let result = compiledLanguages.get(language);
  if (!result) {
    result = compile(language);
    compiledLanguages.set(language, result);
  }
  return result;
}

interface Amount {
  value: number;
  isArticle: boolean;
}

function numericValue(text: string, unit: DurationUnit): number | null {
  if (text.includes(":")) {
    // "1:30 hours" counts on in the next smaller unit; seconds have none
    const [whole, sixtieths] = text.split(":").map(Number);
    return unit === "second" ? null : whole + sixtieths / 60;
  }
  // "1.125 hours" stays a decimal: nothing cooks for a thousand hours
  if (unit !== "hour" && THOUSANDS.test(text)) return Number(text.replace(/[.,]/, ""));
  const match = NUMERIC.exec(text);
  if (!match) return null;
  const [, whole, wholeFraction, numerator, denominator, onlyNumerator, onlyDenominator, onlyFraction] = match;
  const ratio = (top: string, bottom: string) => (Number(bottom) === 0 ? Number.NaN : Number(top) / Number(bottom));
  let value: number;
  if (whole !== undefined) {
    value = Number(whole.replace(",", "."));
    if (wholeFraction) value += FRACTION_GLYPHS[wholeFraction];
    if (numerator !== undefined) value += ratio(numerator, denominator);
  } else if (onlyNumerator !== undefined) {
    value = ratio(onlyNumerator, onlyDenominator);
  } else {
    value = FRACTION_GLYPHS[onlyFraction];
  }
  return Number.isFinite(value) ? value : null;
}

function amountOf(raw: string, unit: DurationUnit, { language, fractions, andAHalf }: Compiled): Amount | null {
  let text = raw.toLowerCase().replace(/\s+/g, " ").trim();
  const fraction = fractions.find(({ pattern }) => pattern.test(text));
  if (fraction) return { value: fraction.value, isArticle: false };
  let half = 0;
  if (andAHalf.test(text)) {
    text = text.replace(andAHalf, "");
    half = 0.5;
  }
  if (language.articles.includes(text)) return { value: 1, isArticle: half === 0 };
  const word = language.numbers[text];
  if (word !== undefined) return { value: word + half, isArticle: false };
  const value = numericValue(text, unit);
  return value === null ? null : { value: value + half, isArticle: false };
}

type Groups = RegExpExecArray & { indices: [number, number][] };

/** `half` is the one after the unit ("an hour and a half") */
function unitAt(match: Groups, group: number, compiledLanguage: Compiled): { unit: DurationUnit; word: string; half: number } | null {
  const word = match[group].toLowerCase().replace(/\.$/, "");
  const unit = compiledLanguage.unitOf.get(word);
  if (!unit) return null;
  const tail = match[0].slice(match.indices[group][1] - match.index);
  return { unit, word, half: tail.trim() === "" ? 0 : 0.5 };
}

function quantityCandidates(text: string, compiledLanguage: Compiled): Candidate[] {
  const found: Candidate[] = [];
  for (const match of text.matchAll(compiledLanguage.quantity) as IterableIterator<Groups>) {
    const unit = unitAt(match, 3, compiledLanguage);
    const amount = unit && amountOf(match[1], unit.unit, compiledLanguage);
    if (!amount) continue;
    if (amount.isArticle && unit.half === 0 && !compiledLanguage.language.articleUnits.includes(unit.unit)) continue;
    // "1990s" is no duration; "30 s" is
    if (unit.word === "s" && match[2] === "") continue;
    const seconds = Math.round((amount.value + unit.half) * durationUnits[unit.unit]);
    if (seconds > 0) found.push({ seconds, start: match.index, end: match.index + match[0].length, unit: durationUnits[unit.unit] });
  }
  return found;
}

function rangeCandidates(text: string, pattern: RegExp, compiledLanguage: Compiled): Candidate[] {
  const found: Candidate[] = [];
  for (const match of text.matchAll(pattern) as IterableIterator<Groups>) {
    const unit = unitAt(match, 3, compiledLanguage);
    const from = unit && amountOf(match[1], unit.unit, compiledLanguage);
    const to = unit && amountOf(match[2], unit.unit, compiledLanguage);
    if (!from || !to) continue;
    const size = durationUnits[unit.unit];
    const seconds = Math.round(from.value * size);
    const maxSeconds = Math.round((to.value + unit.half) * size);
    if (seconds > 0 && maxSeconds > seconds) found.push({ seconds, maxSeconds, start: match.index, end: match.index + match[0].length, unit: size });
  }
  return found;
}

function bareMinuteCandidates(text: string, { bareMinutes }: Compiled): Candidate[] {
  return [...text.matchAll(bareMinutes)].map((match) => {
    const [, hours, ...written] = match;
    const minutes = written.find((group) => group !== undefined);
    return { seconds: Number(hours) * durationUnits.hour + Number(minutes) * durationUnits.minute, start: match.index, end: match.index + match[0].length, unit: durationUnits.minute };
  }).filter(({ seconds }) => seconds > 0);
}

function wordCandidates(text: string, compiledLanguage: Compiled): Candidate[] {
  if (!compiledLanguage.word) return [];
  return [...text.matchAll(compiledLanguage.word)].map((match) => {
    const seconds = compiledLanguage.language.durationWords[match[0].toLowerCase()];
    return { seconds, start: match.index, end: match.index + match[0].length, unit: seconds };
  });
}

/**
 * Ties go to the first found (preferred language). Linear: a picked one is at least as long as later ones, so
 * any overlap covers the later one's first or last character.
 */
function pickLongest(candidates: Candidate[]): Candidate[] {
  const byLength = [...candidates].sort((a, b) => b.end - b.start - (a.end - a.start) || a.start - b.start);
  const taken = new Uint8Array(candidates.reduce((end, candidate) => Math.max(end, candidate.end), 0));
  const picked: Candidate[] = [];
  for (const candidate of byLength) {
    if (taken[candidate.start] || taken[candidate.end - 1]) continue;
    taken.fill(1, candidate.start, candidate.end);
    picked.push(candidate);
  }
  return picked.sort((a, b) => a.start - b.start);
}

/** `combine` may refuse to join two neighbours by returning null */
function joinNeighbours(found: Candidate[], text: string, joins: RegExp, combine: (a: Candidate, b: Candidate) => Candidate | null): Candidate[] {
  const result: Candidate[] = [];
  for (const candidate of found) {
    const previous = result.at(-1);
    const joined = previous && joins.test(text.slice(previous.end, candidate.start)) ? combine(previous, candidate) : null;
    if (joined) result[result.length - 1] = joined;
    else result.push(candidate);
  }
  return result;
}

function joinParts(found: Candidate[], text: string, languages: DurationLanguage[]): Candidate[] {
  const compoundWords = languages.flatMap((language) => language.compoundWords);
  const rangeWords = languages.flatMap((language) => language.rangeWords);
  const compoundGap = new RegExp(String.raw`^\s*(?:(?:${anyOf(compoundWords) || "(?!)"})\s+)?$`, "iu");
  const rangeGap = new RegExp(String.raw`^(?:\s*${DASH}\s*|\s+(?:${anyOf(rangeWords) || "(?!)"})\s+)$`, "iu");
  // Larger unit first, each part a single time
  const compounds = joinNeighbours(found, text, compoundGap, (a, b) =>
    a.maxSeconds === undefined && b.maxSeconds === undefined && b.unit < a.unit
      ? { seconds: a.seconds + b.seconds, start: a.start, end: b.end, unit: b.unit }
      : null);
  return joinNeighbours(compounds, text, rangeGap, (a, b) =>
    a.maxSeconds === undefined && b.maxSeconds === undefined && b.seconds > a.seconds
      ? { seconds: a.seconds, maxSeconds: b.seconds, start: a.start, end: b.end, unit: Math.min(a.unit, b.unit) }
      : null);
}

export interface FindDurationsOptions {
  /** All when left out */
  languages?: DurationLanguage[];
  /** Language code whose reading wins when two languages read the same words differently */
  preferred?: string;
}

/**
 * In text order, without vague ones ("a few minutes"). Every language is tried, as a recipe's `language` does
 * not reliably tell the language of its text.
 */
export function findDurations(text: string, { languages = durationLanguages, preferred }: FindDurationsOptions = {}): DurationMatch[] {
  const ordered = [...languages].sort((a, b) => Number(b.code === preferred) - Number(a.code === preferred));
  const candidates = ordered.flatMap((language) => {
    const compiledLanguage = compiled(language);
    return [
      ...rangeCandidates(text, compiledLanguage.range, compiledLanguage),
      ...compiledLanguage.between.flatMap((pattern) => rangeCandidates(text, pattern, compiledLanguage)),
      ...quantityCandidates(text, compiledLanguage),
      ...bareMinuteCandidates(text, compiledLanguage),
      ...wordCandidates(text, compiledLanguage),
    ];
  });
  const notBefore = ordered.flatMap((language) => language.notBefore);
  // Checked for every language, as "minute steak" is also a German unit word before an English noun. Sticky, so it
  // can test at an offset without copying the text.
  const noun = notBefore.length > 0 ? new RegExp(String.raw`\s+(?:${anyOf(notBefore)})${WORD_END}`, "iuy") : null;
  const isBeforeNoun = (candidate: Candidate) => {
    if (!noun) return false;
    noun.lastIndex = candidate.end;
    return noun.test(text);
  };
  const durations = candidates.filter((candidate) => !isBeforeNoun(candidate));
  return joinParts(pickLongest(durations), text, ordered).map(({ unit: _unit, ...match }) => match);
}

import type { FoodLanguage } from "./foodLanguage";
import { foldText } from "../text";
import { FRACTION_CHARS, UNIT_ALIASES } from "../units";

/** Folded and with single spaces, so "Crème fraîche" becomes "creme fraiche" */
export const foodNameKey = (text: string): string => foldText(text).trim().replace(/\s+/g, " ");

/** No two foods may share one */
export const sameFoodName = (a: string, b: string): boolean => foodNameKey(a) === foodNameKey(b);

/** "2", "1/2", "1,5", "½", "2-3" */
const numberPattern = new RegExp(String.raw`\d+(?:[.,/]\d+)?|[${FRACTION_CHARS}]`, "g");

/** Kept as tokens for the matcher */
const joinSymbols = /[&/+]/g;

/** Folded, without numbers, parentheses or text after a comma (kept with `acrossCommas`) */
export function nameWords(text: string, { acrossCommas = false } = {}): string[] {
  const folded = foldText(text).replace(/\([^)]*\)?|\[[^\]]*\]?/g, " ");
  const beforeComma = folded.split(/[,;:]/)[0];
  const head = acrossCommas ? folded.replace(/[,;:]/g, " ") : beforeComma.trim() ? beforeComma : folded;
  return head
    .replace(numberPattern, " ")
    .replace(/['’`´]/g, "")
    .replace(joinSymbols, (symbol) => ` ${symbol === "+" ? "&" : symbol} `)
    .replace(/[^\p{L}\p{N}&/]+/gu, " ")
    .split(" ")
    .filter(Boolean);
}

export const unitWords = new Set(Object.values(UNIT_ALIASES).flat().filter((alias) => !alias.includes(" ")).map(foldText));

export interface WordSets {
  preparation: Set<string>;
  filler: Set<string>;
  tail: Set<string>;
  barrier: Set<string>;
  kept: Set<string>;
  alternative: Set<string>;
  trailingFiller: Set<string>;
}

export function wordSetsOf(language: FoodLanguage): WordSets {
  const fold = (words: string[]) => new Set(words.map(foldText));
  return {
    preparation: fold(language.preparationWords),
    filler: fold(language.fillerWords),
    tail: fold(language.tailWords),
    barrier: fold([...language.joinWords, ...language.connectorWords]),
    kept: fold(language.keptWords),
    alternative: fold(language.alternativeWords),
    trailingFiller: fold(language.trailingFillerWords),
  };
}

export const isIn = (set: Set<string>, word: string, language: FoodLanguage) => set.has(word) || set.has(language.modifierStem(word));

/** Drops leading units, articles and "of", and preparation and filler words anywhere */
export function coreWords(words: string[], language: FoodLanguage, sets: WordSets): string[] {
  let start = 0;
  while (start < words.length - 1 && (unitWords.has(words[start]) || isIn(sets.filler, words[start], language) || sets.tail.has(words[start]) || (sets.barrier.has(words[start]) && !["&", "/"].includes(words[start])))) {
    start += 1;
  }
  return words.slice(start).filter((word) => !isIn(sets.preparation, word, language) && !isIn(sets.filler, word, language));
}

/** Words before the last one are in their modifier form */
export function keyOf(words: string[], language: FoodLanguage): string {
  return words.map((word, index) => (index < words.length - 1 ? language.modifierStem(word) : word)).join(" ");
}

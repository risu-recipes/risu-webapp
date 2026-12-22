import type { FoodLanguage } from "./foodLanguage";
import { UNIT_ALIASES } from "../units";

/**
 * Lower case, accents dropped except the German umlauts (ä, ö, ü change the word: "Kuchen" is not "Küchen") and
 * ß written ss, so "jalapeño", "Crème fraîche" and "Fuß"/"Fuss" meet their names however they are typed.
 */
export function foldText(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/([aou])\u0308/g, "$1\uE000")
    .replace(/\p{M}/gu, "")
    .replaceAll("\uE000", "\u0308")
    .normalize("NFC")
    .replaceAll("ß", "ss");
}

/** What food names are compared by: folded (see `foldText`) and with single spaces, so "Crème  fraîche" is "creme fraiche" */
export const foodNameKey = (text: string): string => foldText(text).trim().replace(/\s+/g, " ");

/** Whether two texts are the same food name: no two foods may have one, and a food has each name once */
export const sameFoodName = (a: string, b: string): boolean => foodNameKey(a) === foodNameKey(b);

/** Numbers, fractions and ranges ("2", "1/2", "1,5", "½", "2-3") */
const numberPattern = /\d+(?:[.,/]\d+)?|[½⅓⅔¼¾⅕⅛]/g;

/** Words that join or stand between two foods; kept as tokens so the matcher can see them */
const joinSymbols = /[&/+]/g;

/**
 * The words of a name: folded, without numbers, parentheses or what follows a comma ("red onions, finely chopped").
 * With `acrossCommas` the words after commas stay ("boneless, skinless chicken breast").
 */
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

/** The single-word unit spellings ("cloves", "EL", "Dose"), which may stand before a food in its name */
export const unitWords = new Set(Object.values(UNIT_ALIASES).flat().filter((alias) => !alias.includes(" ")).map(foldText));

/** Words a language may write before or after a food without changing which food it is */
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

/**
 * The name without what only says how much or how it is prepared: units, articles and "of" at the start
 * ("a pinch of salt", "2 cloves of garlic", "eine Prise Salz"), and preparation and filler words anywhere.
 */
export function coreWords(words: string[], language: FoodLanguage, sets: WordSets): string[] {
  let start = 0;
  while (start < words.length - 1 && (unitWords.has(words[start]) || isIn(sets.filler, words[start], language) || sets.tail.has(words[start]) || (sets.barrier.has(words[start]) && !["&", "/"].includes(words[start])))) {
    start += 1;
  }
  return words.slice(start).filter((word) => !isIn(sets.preparation, word, language) && !isIn(sets.filler, word, language));
}

/** The key a name or a run of words is looked up by: words before the last one in their modifier form */
export function keyOf(words: string[], language: FoodLanguage): string {
  return words.map((word, index) => (index < words.length - 1 ? language.modifierStem(word) : word)).join(" ");
}

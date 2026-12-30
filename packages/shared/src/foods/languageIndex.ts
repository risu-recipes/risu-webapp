import type { FoodHints, HintClass } from "./foodData";
import type { FoodLanguage } from "./foodLanguage";
import type { WordSets } from "./normalize";
import { keyOf, nameWords, wordSetsOf } from "./normalize";

/** `null` = ambiguous word, stops the search */
export type Entry = { foodId: string; spelling: string } | null;

export interface LanguageIndex {
  language: FoodLanguage;
  sets: WordSets;
  entries: Map<string, Entry>;
  /** Names without spaces ("coconutmilk") */
  compact: Map<string, Entry>;
  /** What an ambiguous word means for each way of measuring it, by the word's key */
  hints: Map<string, { word: string; meanings: Partial<Record<HintClass, string>> }>;
}

export function buildIndex(language: FoodLanguage, names: Iterable<[foodId: string, names: string[]]>, ambiguous: string[], hints: NonNullable<FoodHints["en"]>): LanguageIndex {
  const entries = new Map<string, Entry>();
  const compact = new Map<string, Entry>();
  for (const word of ambiguous) {
    entries.set(keyOf(nameWords(word), language), null);
    compact.set(nameWords(word).join(""), null);
  }
  for (const [foodId, spellings] of names) {
    for (const spelling of spellings) {
      const words = nameWords(spelling);
      const key = keyOf(words, language);
      // The first food keeps a shared name; ambiguous stays ambiguous
      if (key && !entries.has(key)) entries.set(key, { foodId, spelling });
      const joined = words.join("");
      if (joined && !compact.has(joined)) compact.set(joined, { foodId, spelling });
    }
  }
  const hintIndex = new Map(Object.entries(hints).map(([word, meanings]) => [keyOf(nameWords(word), language), { word, meanings }]));
  return { language, sets: wordSetsOf(language), entries, compact, hints: hintIndex };
}

/** The last word is also tried in the singular and without a tail word it ends in ("Knoblauchzehen") */
export function lookUp(index: LanguageIndex, words: string[], hintClass?: HintClass): Entry | undefined {
  const { language, entries, sets } = index;
  const last = words.at(-1)!;
  const lead = words.slice(0, -1);
  const forms = [last, ...language.singulars(last)];
  for (const tail of sets.tail) {
    if (last.length >= tail.length + 3 && last.endsWith(tail)) forms.push(last.slice(0, -tail.length));
  }
  for (const form of forms) {
    const key = keyOf([...lead, form], language);
    if (!entries.has(key)) continue;
    const entry = entries.get(key)!;
    const hint = entry === null && hintClass ? index.hints.get(key) : undefined;
    const meant = hint && hintClass ? hint.meanings[hintClass] : undefined;
    return meant && hint ? { foodId: meant, spelling: hint.word } : entry;
  }
  return undefined;
}

/** Only the whole name, never a part */
export function compactLookUp(index: LanguageIndex, words: string[]): Entry | undefined {
  const joined = words.join("");
  if (!joined) return undefined;
  for (const form of [joined, ...index.language.singulars(joined)]) {
    if (index.compact.has(form)) return index.compact.get(form);
  }
  return undefined;
}

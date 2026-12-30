import type { FoodContent } from "./contents";
import type { FoodLanguage } from "./foodLanguage";
import { foldText } from "../text";

export interface Promises {
  contents: FoodContent[];
  /** Positions of the words that promise something, which name no food themselves */
  words: ReadonlySet<number>;
  /** Whether the words say nothing else: "(vegan and gluten-free)" may speak for the food before it, "(vegan if needed)" may not */
  isAll: boolean;
}

/** Reads what words promise to leave out ("vegan", "gluten-free"), unless they take it back ("not vegan") */
export function createPromiseReader(languages: readonly FoodLanguage[]): (words: readonly string[]) => Promises {
  const phrases = languages.flatMap(({ freeFromWords, modifierStem }) =>
    Object.entries(freeFromWords).map(([phrase, contents]) => ({ words: phrase.split(" "), joined: phrase.replaceAll(" ", ""), contents, modifierStem }))
  );
  const negations = languages.flatMap(({ negationWords, modifierStem }) => negationWords.map((word) => ({ word, modifierStem })));
  const quietWords = new Set(languages.flatMap(({ joinWords, fillerWords }) => [...joinWords, ...fillerWords]).map(foldText));

  return (words) => {
    const contents: FoodContent[] = [];
    const read = new Set<number>();
    const isNegated = (at: number) => at > 0 && negations.some(({ word, modifierStem }) => modifierStem(words[at - 1]) === word || words[at - 1] === word);
    for (const phrase of phrases) {
      for (let at = 0; at < words.length; at += 1) {
        const stemAt = (offset: number) => (at + offset < words.length ? phrase.modifierStem(words[at + offset]) : undefined);
        const isPhrase = phrase.words.every((word, offset) => stemAt(offset) === word);
        if ((!isPhrase && stemAt(0) !== phrase.joined) || isNegated(at)) continue;
        contents.push(...phrase.contents);
        for (let offset = 0; offset < (isPhrase ? phrase.words.length : 1); offset += 1) read.add(at + offset);
      }
    }
    return { contents, words: read, isAll: read.size > 0 && words.every((word, at) => read.has(at) || quietWords.has(word)) };
  };
}

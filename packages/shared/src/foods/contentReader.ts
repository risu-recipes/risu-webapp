import type { FoodContent } from "./contents";
import type { Run } from "./foodRuns";
import type { LanguageIndex } from "./languageIndex";
import { foldText } from "../text";
import { sortContents } from "./contents";
import { createRunFinder } from "./foodRuns";
import { foodMatchLanguages } from "./languages";
import { nameWords } from "./normalize";
import { createPromiseReader } from "./promises";
import { foodLanguageOf } from "./search";

/** The food a person chose in place of the one the name was matched to */
export interface ReplacedFood {
  matched: string | undefined;
  chosen: string;
}

export type ContentReader = (name: string, recipeLanguage: string | undefined, replaced?: ReplacedFood) => readonly FoodContent[];

/** Cache cap, far above a library's names; then it starts over */
const maxRemembered = 20_000;

/** With the sign that ends each */
function clausesOf(name: string): { words: string[]; endsWith: string | undefined }[] {
  const parts = name.split(/([,;:()[\]])/);
  return parts.flatMap((clause, position) => {
    const words = position % 2 === 0 ? nameWords(clause) : [];
    return words.length > 0 ? [{ words, endsWith: parts[position + 1] }] : [];
  });
}

const leaveOut = (run: Run, contents: readonly FoodContent[]): Run => ({ ...run, leftOut: [...run.leftOut, ...contents] });

/**
 * Says what an ingredient contains by everything its text names, in any language, where the matcher settles for
 * the one food that fits best: "walnut bread" is bread and walnuts. Words nothing explains count as containing nothing.
 */
export function createContentReader(indexes: readonly LanguageIndex[], containsOf: (foodId: string) => readonly FoodContent[] | null): ContentReader {
  const languages = indexes.map((index) => index.language);
  const wordsOf = (key: "alternativeWords" | "joinWords" | "withoutWords" | "withWords" | "conditionWords") => new Set(languages.flatMap((language) => language[key]).map(foldText));
  const alternatives = wordsOf("alternativeWords");
  const joins = wordsOf("joinWords").add("/");
  const withoutWords = wordsOf("withoutWords");
  const withWords = wordsOf("withWords");
  const conditions = wordsOf("conditionWords");
  const runsIn = createRunFinder(indexes, containsOf);
  const promisesIn = createPromiseReader(languages);

  /** A promise counts up to the next "or" or "and": "vegan butter or cream" says nothing about the cream */
  const keepPromises = (words: string[], runs: Run[]): Run[] => {
    const separators = words.flatMap((word, at) => (alternatives.has(word) || joins.has(word) ? [at] : []));
    const segments = [-1, ...separators].map((separator, position) => {
      const [start, end] = [separator + 1, separators[position] ?? words.length];
      const own = words.slice(start, end);
      return { start, end, promised: promisesIn(own).contents, isEmpty: !runs.some((run) => run.start >= start && run.start < end), words: own.length };
    });
    // "regular or gluten-free pasta" leaves the choice
    const isChoice = (position: number) => [position - 1, position + 1].some((other) => {
      const segment = segments[other];
      return segment?.isEmpty && segment.words <= 1 && segment.promised.length === 0 && alternatives.has(words[Math.max(segments[position].start, segment.start) - 1]);
    });
    let carried: FoodContent[] = [];
    return segments.flatMap(({ start, end, promised, isEmpty }, position) => {
      const all = isChoice(position) ? [] : [...carried, ...promised];
      // "vegan and gluten-free pasta"
      carried = isEmpty && joins.has(words[end]) ? all : [];
      return runs.filter((run) => run.start >= start && run.start < end).map((run) => leaveOut(run, all));
    });
  };

  /** "pasta without egg and milk with cheese" */
  const dropWithout = (words: string[], runs: Run[]): Run[] => {
    const without = words.findIndex((word) => withoutWords.has(word));
    if (without === -1) return runs;
    const next = words.findIndex((word, at) => at > without && withWords.has(word));
    const end = next === -1 ? words.length : next;
    const omitted = runs.filter((run) => run.start > without && run.start < end).flatMap((run) => run.contents);
    return runs.filter((run) => run.start < without || run.start >= end).map((run) => (run.start < without ? leaveOut(run, omitted) : run));
  };

  const read = (name: string, own: LanguageIndex["language"], replaced?: ReplacedFood): FoodContent[] => {
    let runs: Run[] = [];
    let latest: Run[] = [];
    const clauses = clausesOf(name);
    for (const [position, { words, endsWith }] of clauses.entries()) {
      const promises = promisesIn(words);
      // The "gluten" in "gluten-free"
      const isPromise = (run: Run) => words.slice(run.start, run.end).every((_, offset) => promises.words.has(run.start + offset));
      const found = dropWithout(words, keepPromises(words, runsIn(words, own).filter((run) => !isPromise(run))));
      if (found.length > 0) {
        runs = [...runs, ...latest];
        latest = found;
      } else if (promises.isAll && endsWith !== ":" && !conditions.has(clauses[position + 1]?.words[0])) {
        // "butter (vegan)"
        latest = latest.map((run) => leaveOut(run, promises.contents));
      }
    }
    runs = [...runs, ...latest];
    if (replaced) {
      const chosen = { contents: containsOf(replaced.chosen) ?? [], foodId: replaced.chosen, isGuess: false };
      const isMatched = (run: Run) => (replaced.matched === undefined ? run.isGuess : run.foodId === replaced.matched);
      runs = runs.some(isMatched) ? runs.map((run) => (isMatched(run) ? { ...run, ...chosen } : run)) : [...runs, { start: 0, end: 0, leftOut: [], ...chosen }];
    }
    return sortContents(runs.flatMap(({ contents, leftOut }) => contents.filter((content) => !leftOut.includes(content))));
  };

  // Names repeat a lot, so results are cached
  const remembered = new Map<string, readonly FoodContent[]>();
  return (name, recipeLanguage, replaced) => {
    const code = foodLanguageOf(recipeLanguage);
    const key = JSON.stringify([code, replaced?.matched, replaced?.chosen, name]);
    let contents = remembered.get(key);
    if (!contents) {
      contents = read(name, foodMatchLanguages[code], replaced);
      if (remembered.size >= maxRemembered) remembered.clear();
      remembered.set(key, contents);
    }
    return contents;
  };
}

import type { Candidate, PlannedRecipe } from "../../mealPlan/planFill";
import { foldText } from "@risu/shared/text";
import { longestUnusedFirst } from "../../mealPlan/planFill";

/** The AI reads them all, so more would cost more and take longer */
export const maxOffered = 250;
/** Leaves room for others when a wish names a common ingredient */
const maxWished = 150;

export interface RecipeText {
  title: string;
  /** Names, the first ones first */
  ingredients: readonly string[];
}

const wordsOf = (text: string) => foldText(text).split(/[^\p{L}\p{N}]+/u).filter((word) => word.length > 2);

/** Short words only match the start of a word, else "ei" is in every "Reis" */
const minInside = 5;
const isAlike = (wished: string, word: string) => word.startsWith(wished) || (word.length > 3 && wished.startsWith(word)) || (wished.length >= minInside && word.includes(wished));

function matchesWish(wishes: readonly string[], { title, ingredients }: RecipeText): boolean {
  const words = wordsOf([title, ...ingredients].join(" "));
  return wishes.some((wished) => words.some((word) => isAlike(wished, word)));
}

/** One of each list in turn, without repeats */
function takeTurns<T>(lists: readonly (readonly T[])[], max: number): T[] {
  const taken = new Set<T>();
  const longest = Math.max(0, ...lists.map((list) => list.length));
  for (let index = 0; index < longest; index++) {
    for (const list of lists) {
      if (index < list.length && taken.size < max) taken.add(list[index]);
    }
  }
  return [...taken];
}

interface OfferArgs {
  /** What may go into each slot or group of slots */
  pools: readonly (readonly Candidate[])[];
  texts: ReadonlyMap<string, RecipeText>;
  /** What the person wrote */
  wishes: string;
  /** Ids to offer in any case, as they are in the suggestion the talk is about */
  current: ReadonlySet<string>;
  planned: readonly PlannedRecipe[];
  seed: string;
}

/**
 * The recipes the AI may choose from: what the wishes name first, then the ones unused for longest. Every pool gets its
 * share, and so do saved recipes and those of Discover
 */
export function offeredRecipes({ pools, texts, wishes, current, planned, seed }: OfferArgs): Candidate[] {
  const all = [...new Set(pools.flat())];
  const words = [...new Set(wordsOf(wishes))];
  const wished = words.length === 0 ? [] : all.filter(({ id }) => matchesWish(words, texts.get(id) ?? { title: "", ingredients: [] }));
  const isWished = new Set(wished);
  const inTurns = (list: readonly Candidate[]) => {
    const sorted = longestUnusedFirst(list, planned, seed);
    return takeTurns([sorted.filter(({ isUnsaved }) => !isUnsaved), sorted.filter(({ isUnsaved }) => isUnsaved)], maxOffered);
  };
  const first = [...all.filter(({ id }) => current.has(id)), ...takeTurns(pools.map((pool) => inTurns(pool.filter((candidate) => isWished.has(candidate)))), maxWished)];
  return [...new Set([...first, ...takeTurns(pools.map(inTurns), maxOffered)])].slice(0, maxOffered);
}

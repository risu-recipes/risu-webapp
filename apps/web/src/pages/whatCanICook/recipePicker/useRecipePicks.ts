import type { SimilarRecipes } from "@risu/shared/cook";
import type { RecipeSummary } from "@risu/shared/recipe";
import type { Found } from "../useFind";
import { useState } from "react";

interface Known {
  answer?: Found<SimilarRecipes>;
  /** Every picked recipe an answer had, so one that is tapped away can be tapped again */
  seen: RecipeSummary[];
  /** Ids an answer did not have: deleted, private or made up, which the server does not tell apart */
  gone: string[];
}

function learnt({ seen, gone }: Known, answer: Found<SimilarRecipes>): Known {
  const { picked } = answer.results;
  const byId = new Map(picked.map((recipe) => [recipe.id, recipe]));
  return {
    answer,
    seen: [...seen.map((recipe) => byId.get(recipe.id) ?? recipe), ...picked.filter((recipe) => !seen.some(({ id }) => id === recipe.id))],
    gone: [...new Set([...gone, ...answer.ids])].filter((id) => !byId.has(id)),
  };
}

interface RecipePicksOptions {
  /** The last answer of the search for the picks */
  answer: Found<SimilarRecipes> | undefined;
  hasFailed: boolean;
  /** The recipes to pick from are on screen */
  isOpen: boolean;
}

/** The picked recipes of the address without the ones that are gone, and what the picker shows of them while the page is open */
export function useRecipePicks(ids: readonly string[], { answer, hasFailed, isOpen }: RecipePicksOptions) {
  const [known, setKnown] = useState<Known>({ seen: [], gone: [] });
  if (answer && answer !== known.answer) setKnown(learnt(known, answer));
  // A tapped recipe was on screen, so only those the page was opened with may be gone
  const [arrivedWith] = useState(ids);
  const [first, setFirst] = useState<readonly string[]>();
  if (isOpen && !first) setFirst(ids);
  const isGone = (id: string) => known.gone.includes(id);
  return {
    picked: ids.filter((id) => !isGone(id)),
    isGone,
    /** Whether it is known which of the picks are there */
    isChecked: known.answer !== undefined || hasFailed || !ids.some((id) => arrivedWith.includes(id)),
    seen: known.seen.filter(({ id }) => !isGone(id)),
    /** What was picked when the picker opened */
    first: first ?? ids,
  };
}

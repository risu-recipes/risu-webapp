import type { MealPlanMatches, MealPlanSuggestions } from "@risu/shared/mealPlan";
import type { Place } from "../useEntryActions";
import { maxMatches } from "@risu/shared/mealPlan";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { getMatches, getSuggestions } from "../../../api/mealPlan";
import { useAsync } from "../../../hooks/useAsync";
import { useToastAction } from "../../../hooks/useToastAction";

/** How many recipes that fit the rules are shown before "Show all" */
export const matchesShown = 5;

export interface SlotIdeas {
  /** The recipes the slot's rules allow; the first few until all are asked for */
  fits: MealPlanMatches;
  /** Recipes that use up what the days before buy, without the ones in `fits` */
  suggestions: MealPlanSuggestions["suggestions"];
}

const noMatches: MealPlanMatches = { matches: [], total: 0 };
const noSuggestions: MealPlanSuggestions = { suggestions: [] };

/** Ideas are an extra above all recipes: one that fails to load is left out */
const orElse = <T>(fallback: T) => (error: unknown) => {
  console.error(error);
  return fallback;
};

/** What to offer for a slot before all recipes. Loaded once while the sheet is open, both groups together, so they appear at once. */
export function useSlotIdeas({ date, slotId }: Place, suggestsUseUp: boolean) {
  const { t } = useTranslation("common");
  const load = useCallback(
    () => Promise.all([
      getMatches({ date, slotId, limit: matchesShown }).catch(orElse(noMatches)),
      suggestsUseUp ? getSuggestions(date).catch(orElse(noSuggestions)) : noSuggestions,
    ]),
    [date, slotId, suggestsUseUp]
  );
  const { data } = useAsync(load);
  const [all, setAll] = useState<MealPlanMatches | null>(null);
  const { isPending, run } = useToastAction();

  let ideas: SlotIdeas | undefined;
  if (data) {
    const fits = all ?? data[0];
    const shown = new Set(fits.matches.map((match) => match.recipe.id));
    ideas = { fits, suggestions: data[1].suggestions.filter((suggestion) => !shown.has(suggestion.recipe.id)) };
  }
  return {
    /** Undefined while they load */
    ideas,
    isLoadingAll: isPending,
    loadAll: () => void run(async () => setAll(await getMatches({ date, slotId, limit: maxMatches })), { failure: t("loadMoreFailed") }),
  };
}

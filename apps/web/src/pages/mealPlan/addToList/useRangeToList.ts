import type { PlanToListResult } from "@risu/shared/mealPlan";
import type { DateRange } from "../utils/planRange";
import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { addRangeToList, getMealPlan } from "../../../api/mealPlan";
import { useAsync } from "../../../hooks/useAsync";
import { useToastAction } from "../../../hooks/useToastAction";
import { isRangeValid, plannedRecipes, servingsOverrides } from "../utils/rangeToList";

/** The dates to shop for, the recipes planned in them with the servings to shop for, and the call that puts them on the list */
export function useRangeToList(initial: DateRange) {
  const { t } = useTranslation("mealPlan");
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [chosen, setChosen] = useState<Record<string, number>>({});
  const [result, setResult] = useState<PlanToListResult | null>(null);
  const { isPending, run } = useToastAction();

  const isValid = isRangeValid(from, to);
  const load = useCallback(() => (isValid ? getMealPlan(from, to) : Promise.resolve(null)), [from, to, isValid]);
  const { data, isLoading, error, retry } = useAsync(load);
  const recipes = useMemo(() => plannedRecipes(data?.entries ?? []), [data]);

  const servingsOf = (recipeId: string, fallback: number) => chosen[recipeId] ?? fallback;

  return {
    from,
    to,
    isValid,
    setRange: (range: DateRange) => {
      setFrom(range.from);
      setTo(range.to);
    },
    setFrom,
    setTo,
    recipes,
    isLoading: isValid && isLoading,
    error,
    retry,
    servingsOf,
    setServings: (recipeId: string, servings: number) => setChosen((current) => ({ ...current, [recipeId]: servings })),
    result,
    isPending,
    /** Answers whether it worked */
    submit: () =>
      run(
        async () => {
          setResult(await addRangeToList({ from, to, servings: servingsOverrides(recipes, chosen) }));
        },
        { failure: t("toast.listFailed") }
      ),
  };
}

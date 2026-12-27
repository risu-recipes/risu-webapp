import type { FoodLink } from "./editorFoods";
import type { Ingredient } from "@/models/recipe";
import { useMemo, useState } from "react";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { linkOf } from "./editorFoods";
import { useFoods } from "./foodsContext";

export const liveMatchDelayMs = 300;

interface FoodLinkState {
  now: FoodLink;
  /** Follows typing after a pause; picks and choices show at once */
  shown: FoodLink;
  /**
   * The name of the suggestion just picked: its link shows without the pause, and it gets no suggestions until
   * it is typed on
   */
  pickedName: string | null;
  setPickedName: (name: string) => void;
}

export function useFoodLink(ingredient: Ingredient): FoodLinkState {
  const { foods, language } = useFoods();
  const [pickedName, setPickedName] = useState<string | null>(null);
  const name = useDebouncedValue(ingredient.name, liveMatchDelayMs, (value) => value === pickedName || value === "");
  const { amount, unit, food } = ingredient;
  // Matched only when this row or the list changes
  const now = useMemo(() => linkOf(foods, { name: ingredient.name, amount, unit, food }, language), [foods, ingredient.name, amount, unit, food, language]);
  const shownLive = useMemo(() => (food === undefined ? linkOf(foods, { name, amount, unit, food: undefined }, language) : null), [foods, name, amount, unit, food, language]);
  return { now, shown: shownLive ?? now, pickedName, setPickedName };
}

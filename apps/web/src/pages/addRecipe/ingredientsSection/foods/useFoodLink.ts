import type { Ingredient } from "../../../../models/recipe";
import type { FoodLink } from "./editorFoods";
import { useMemo, useState } from "react";
import { useDebouncedValue } from "../../../../hooks/useDebouncedValue";
import { linkOf } from "./editorFoods";
import { useFoods } from "./foodsContext";

/** How long the name has to stay the same before the picture shows what it matches */
export const liveMatchDelayMs = 300;

interface FoodLinkState {
  /** The link right now, for the food sheet and the ingredient's sheet */
  now: FoodLink;
  /** The link the picture shows: it follows typing after a short pause (a picked suggestion or a choice shows at once) */
  shown: FoodLink;
  /** The name a suggestion was just picked for: it shows without the pause, and suggests nothing until typed on */
  pickedName: string | null;
  setPickedName: (name: string) => void;
}

export function useFoodLink(ingredient: Ingredient): FoodLinkState {
  const { foods, language } = useFoods();
  const [pickedName, setPickedName] = useState<string | null>(null);
  const name = useDebouncedValue(ingredient.name, liveMatchDelayMs, (value) => value === pickedName || value === "");
  const { amount, unit, food } = ingredient;
  // Matched only when the line or the list changes, not when another row is typed in
  const now = useMemo(() => linkOf(foods, { name: ingredient.name, amount, unit, food }, language), [foods, ingredient.name, amount, unit, food, language]);
  const shownLive = useMemo(() => (food === undefined ? linkOf(foods, { name, amount, unit, food: undefined }, language) : null), [foods, name, amount, unit, food, language]);
  return { now, shown: shownLive ?? now, pickedName, setPickedName };
}

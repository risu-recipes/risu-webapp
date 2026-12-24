import type { HaveStatus } from "@risu/shared/foods/pantry";
import type { Ingredient } from "@risu/shared/recipe";
import type { FC, PropsWithChildren } from "react";
import { haveStatusOf, parseHaveFoods } from "@risu/shared/foods/pantry";
import { createContext, use, useMemo } from "react";
import { useSearchParams } from "react-router";
import { useAuth } from "../../../contexts/authContext";
import { useRecipePage } from "../../../contexts/recipePageContext";
import { useFoodIndex } from "../../../hooks/useFoodIndex";
import { useStaples } from "../../../hooks/useStaples";
import { getAllIngredients } from "../../../utils/recipeUtils/recipeHelpers";

/** A food the recipe counts, with how it stands and its lines */
export interface CountedFood {
  foodId: string;
  status: Exclude<HaveStatus, "neutral">;
  /** Its lines that count, in recipe order (the first names it) */
  ingredients: Ingredient[];
}

/** How each ingredient stands against the foods you have (opened from "What can I cook?") */
export interface HaveCheck {
  /** By ingredient id; ingredients without a food or with a small measure are "neutral" */
  statuses: ReadonlyMap<string, HaveStatus>;
  /** Each counted food once, as the search counts them: a food on two lines is one food */
  foods: readonly CountedFood[];
}

/** The check, or what to show while it cannot be worked out: the staples failed to load (with a retry) */
export type HaveState = { check: HaveCheck } | { error: unknown; retry: () => void };

const HaveContext = createContext<HaveState | null>(null);

/** The check of the recipe page, null when it was not opened from "What can I cook?" or is still loading */
export const useHaveState = (): HaveState | null => use(HaveContext);

/** Just the check, for the parts that have nothing to show without it */
export const useHaveCheck = (): HaveCheck | null => {
  const state = use(HaveContext);
  return state && "check" in state ? state.check : null;
};

/** Reads the foods only when there is something to check, so a plain recipe page loads nothing more */
const Check: FC<PropsWithChildren<{ have: string[] }>> = ({ have, children }) => {
  const { recipe } = useRecipePage();
  const { foods } = useFoodIndex();
  const { staples, error, retry } = useStaples();
  const state = useMemo((): HaveState | null => {
    if (error !== undefined) return { error, retry };
    if (!foods || !staples) return null;
    const parentOf = (id: string) => foods.byId.get(id)?.parent;
    const statuses = new Map<string, HaveStatus>();
    const byFood = new Map<string, CountedFood>();
    for (const ingredient of getAllIngredients(recipe)) {
      const foodId = recipe.ingredientFoods[ingredient.id]?.id;
      const status = haveStatusOf(ingredient, foodId, have, staples.foodIds, parentOf);
      statuses.set(ingredient.id, status);
      if (!foodId || status === "neutral") continue;
      const known = byFood.get(foodId);
      if (known) known.ingredients.push(ingredient);
      else byFood.set(foodId, { foodId, status, ingredients: [ingredient] });
    }
    return { check: { statuses, foods: [...byFood.values()] } };
  }, [foods, staples, error, retry, recipe, have]);
  return <HaveContext value={state}>{children}</HaveContext>;
};

/** Gives the recipe page what you have of it when the URL holds `have` (food ids) and someone is signed in */
export const HaveProvider: FC<PropsWithChildren> = ({ children }) => {
  const { user } = useAuth();
  const [params] = useSearchParams();
  const value = params.get("have");
  const have = useMemo(() => parseHaveFoods(value), [value]);
  return user && have.length > 0 ? <Check have={have}>{children}</Check> : children;
};

import type { DailyNeeds, TargetKey } from "@risu/shared/nutrition/dailyNeeds";
import type { NutritionHighlight } from "@risu/shared/nutrition/highlights";
import type { MealShare } from "@risu/shared/nutrition/meals";
import type { RecipeNutrition } from "@risu/shared/recipe";
import type { Recipe } from "@/models/recipe";
import { isSmallMeasure } from "@risu/shared/foods/grams";
import { referenceNeeds } from "@risu/shared/nutrition/dailyNeeds";
import { nutritionHighlights } from "@risu/shared/nutrition/highlights";
import { mealShareOf, servingsFor } from "@risu/shared/nutrition/meals";
import { roundKcal } from "@risu/shared/recipe";

export interface NutrientRow {
  key: TargetKey;
  grams: number;
  /** Percent of the day's target (see `percentOf`); may pass 100 */
  percent: number;
  /** Coloured when the nutrient is a highlight */
  kind: NutritionHighlight["kind"] | null;
  isPart: boolean;
}

/** More servings than this are not suggested: the card calls the recipe a light dish instead */
export const maxSuggestedServings = 20;

export interface ServingsSuggestion {
  kind: "servings";
  /** In halves, at most `maxSuggestedServings` */
  servings: number;
  /** What a serving is counted in: null for servings, else the recipe's own word as written ("Burritos") */
  unit: string | null;
  /** Energy of the suggested servings, rounded as the app rounds kcal (`roundKcal`) */
  kcal: number;
  /** Percent of the day (see `percentOf`) */
  percent: number;
}

export interface LightDishSuggestion {
  kind: "light";
  /** As in `ServingsSuggestion`: null for servings, else the recipe's own word */
  unit: string | null;
  /** Energy of one serving (or one of what the recipe makes), rounded as the app rounds kcal */
  kcal: number;
}

export type ServingSuggestion = ServingsSuggestion | LightDishSuggestion;

export interface NutritionComparison {
  /** Against the person's own day, or the 2,000 kcal reference day */
  isPersonal: boolean;
  /** Percent of the day's energy in what the values are for (see `percentOf`) */
  percent: number;
  /**
   * The share of the day a meal of this recipe is (`share`, whole percent, also where its mark sits on the bar) and the
   * category it comes from (`name`, null for a main meal); only against the person's own day
   */
  meal: MealShare | null;
  /** Only against the person's own day */
  suggestion: ServingSuggestion | null;
  highlights: NutritionHighlight[];
  rows: NutrientRow[];
}

export const nutrientRowKeys: { key: TargetKey; isPart: boolean }[] = [
  { key: "protein", isPart: false },
  { key: "carbs", isPart: false },
  { key: "sugar", isPart: true },
  { key: "fat", isPart: false },
  { key: "saturatedFat", isPart: true },
  { key: "fibre", isPart: false },
  { key: "salt", isPart: false },
];

/** Exact share when it would round to 0, so `formatPercent` writes "<1%" */
export function percentOf(part: number, whole: number): number {
  if (!(whole > 0) || !(part > 0)) return 0;
  const percent = (part / whole) * 100;
  return Math.round(percent) || percent;
}

/** One serving or one unit of the yield is comparable; only the whole recipe is not */
export function isComparable(nutrition: RecipeNutrition): boolean {
  return nutrition.per !== "recipe";
}

/**
 * How many servings suit a meal goes by the largest day share among the recipe's categories, else a main meal.
 * Null when the values cannot be compared.
 */
export function nutritionComparison(nutrition: RecipeNutrition, recipe: Pick<Recipe, "categories" | "amountsTo">, needs: DailyNeeds | null): NutritionComparison | null {
  if (!isComparable(nutrition)) return null;
  const day = needs ?? referenceNeeds;
  const { values } = nutrition;
  const highlights = nutritionHighlights(values);
  const kindOf = (key: TargetKey) => highlights.find((highlight) => highlight.key === key)?.kind ?? null;
  const meal = needs ? mealShareOf(recipe.categories) : null;
  let suggestion: ServingSuggestion | null = null;
  if (needs && meal && values.kcal > 0) {
    const servings = servingsFor(values.kcal, needs, meal.share);
    const unit = nutrition.per === "unit" ? recipe.amountsTo.unit.trim() : null;
    suggestion =
      servings > maxSuggestedServings
        ? { kind: "light", unit, kcal: roundKcal(values.kcal) }
        : { kind: "servings", servings, unit, kcal: roundKcal(servings * values.kcal), percent: percentOf(servings * values.kcal, needs.kcal) };
  }
  return {
    isPersonal: needs !== null,
    percent: percentOf(values.kcal, day.kcal),
    meal,
    suggestion,
    highlights,
    rows: nutrientRowKeys.map(({ key, isPart }) => ({ key, isPart, grams: values[key], percent: percentOf(values[key], day.targets[key]), kind: kindOf(key) })),
  };
}

/**
 * Empty unless these are exactly the ingredients the estimate left out. Small measures without a food ("1
 * pinch") are not counted, so they are not named.
 */
export function leftOutIngredients(recipe: Pick<Recipe, "ingredientCategories" | "ingredientFoods">, nutrition: RecipeNutrition): string[] {
  const names = recipe.ingredientCategories
    .flatMap((category) => category.ingredients)
    .filter((ingredient) => ingredient.amount > 0 && !recipe.ingredientFoods[ingredient.id] && !isSmallMeasure(ingredient.unit))
    .map((ingredient) => ingredient.name.trim());
  return names.length === nutrition.total - nutrition.counted ? names : [];
}

import type { DailyNeeds, TargetKey } from "@risu/shared/nutrition/dailyNeeds";
import type { NutritionHighlight } from "@risu/shared/nutrition/highlights";
import type { MealShare } from "@risu/shared/nutrition/meals";
import type { RecipeNutrition } from "@risu/shared/recipe";
import type { Recipe } from "../../models/recipe";
import { isSmallMeasure } from "@risu/shared/foods/grams";
import { referenceNeeds } from "@risu/shared/nutrition/dailyNeeds";
import { nutritionHighlights } from "@risu/shared/nutrition/highlights";
import { mealShareOf, servingsFor } from "@risu/shared/nutrition/meals";

/** One line of the opened card: a nutrient against the day */
export interface NutrientRow {
  key: TargetKey;
  grams: number;
  /** Whole percent of the day's target; may pass 100 */
  percent: number;
  /** Coloured when the nutrient is a highlight */
  kind: NutritionHighlight["kind"] | null;
  /** Sugar and saturated fat sit under carbs and fat */
  isPart: boolean;
}

export interface ServingSuggestion {
  /** In halves; may be large for a light recipe */
  servings: number;
  /** What a serving is counted in: null for servings, else the recipe's own word as written ("Burritos") */
  unit: string | null;
  /** Energy of the suggested servings, rounded to tens */
  kcal: number;
  /** Whole percent of the day */
  percent: number;
}

export interface NutritionComparison {
  /** Against the person's own day, or the 2,000 kcal reference day */
  isPersonal: boolean;
  /** Whole percent of the day's energy in what the values are for */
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

const rowKeys: { key: TargetKey; isPart: boolean }[] = [
  { key: "protein", isPart: false },
  { key: "carbs", isPart: false },
  { key: "sugar", isPart: true },
  { key: "fat", isPart: false },
  { key: "saturatedFat", isPart: true },
  { key: "fibre", isPart: false },
  { key: "salt", isPart: false },
];

const percentOf = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

/**
 * Whether the values can be compared with a day: one serving, or one of what the recipe makes ("per loaf", "1 of 12
 * cookies"), which is a portion too. Only the whole recipe is shown without comparisons.
 */
export function isComparable(nutrition: RecipeNutrition): boolean {
  return nutrition.per !== "recipe";
}

/**
 * What the nutrition card compares: the share of the day, the nutrient rows, the highlights and, with the person's own
 * day, how many servings (or of what the recipe makes) suit them for the recipe's meal: the largest share of the day
 * among its categories, else a main meal. Null when the values cannot be compared.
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
    const kcal = Math.round((servings * values.kcal) / 10) * 10;
    const unit = nutrition.per === "unit" ? recipe.amountsTo.unit.trim() : null;
    suggestion = { servings, unit, kcal, percent: percentOf(servings * values.kcal, needs.kcal) };
  }
  return {
    isPersonal: needs !== null,
    percent: percentOf(values.kcal, day.kcal),
    meal,
    suggestion,
    highlights,
    rows: rowKeys.map(({ key, isPart }) => ({ key, isPart, grams: values[key], percent: percentOf(values[key], day.targets[key]), kind: kindOf(key) })),
  };
}

/**
 * Names of the ingredients with an amount that have no food, when they are exactly the ones the estimate left out
 * (others can be left out for an unknown weight, which only the server knows); else an empty list. Small measures
 * ("1 pinch") without a food are not counted either way, so they are not named.
 */
export function leftOutIngredients(recipe: Pick<Recipe, "ingredientCategories" | "ingredientFoods">, nutrition: RecipeNutrition): string[] {
  const names = recipe.ingredientCategories
    .flatMap((category) => category.ingredients)
    .filter((ingredient) => ingredient.amount > 0 && !recipe.ingredientFoods[ingredient.id] && !isSmallMeasure(ingredient.unit))
    .map((ingredient) => ingredient.name.trim());
  return names.length === nutrition.total - nutrition.counted ? names : [];
}

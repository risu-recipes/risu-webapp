import type { Food, NutrientKey } from "@risu/shared/foods/foodData";
import type { Recipe, RecipeInput, RecipeNutrition } from "@risu/shared/recipe";
import type { Catalog } from "./catalog";
import { nutrientKeys } from "@risu/shared/foods/foodData";
import { gramsOf, isSmallMeasure } from "@risu/shared/foods/grams";
import { nutritionPer, roundKcal } from "@risu/shared/recipe";
import { roundTo } from "@risu/shared/units";
import { ingredientFoodsOf, linksOf } from "./recipeFoods";

type RecipeForNutrition = Pick<RecipeInput, "language" | "ingredientCategories" | "amountsTo">;

/** The share of the ingredients, and of the known weight, that must be counted before an estimate is shown */
export const nutritionCoverage = 0.8;

/** An ingredient without a food is weighed only when its unit is a weight ("200 g") */
const unweighable: Pick<Food, "density" | "units"> = { density: null, units: {} };

/** Energy under this many kcal is not worth a card (a cup of tea, a little stock) */
const minimumKcal = 1;

const roundValue = (key: NutrientKey, value: number) => {
  if (key === "kcal") return roundKcal(value);
  return value < 10 ? roundTo(value, 1) : Math.round(value);
};

/**
 * The recipe's nutrition from the per-100 g values of the foods its ingredients are linked to, or null when too
 * little is known. Only ingredients with an amount take part. One counts when its food has nutrition and its grams
 * are known. Shown when at least `nutritionCoverage` of those ingredients count and they make up at least that share
 * of the weight that can be told (unlinked ingredients weigh in only when measured by weight). A small measure that
 * cannot be counted (a pinch of an unlinked spice mix, a teaspoon of something without a known weight) is left out of
 * both, so a little seasoning does not hide the estimate.
 */
export function nutritionOf(catalog: Catalog, recipe: RecipeForNutrition, links = linksOf(catalog, recipe)): RecipeNutrition | null {
  const foods = new Map(links.map(({ ingredient, food }) => [ingredient, food]));
  const sums = Object.fromEntries(nutrientKeys.map((key) => [key, 0])) as Record<NutrientKey, number>;
  let total = 0;
  let counted = 0;
  let knownGrams = 0;
  let countedGrams = 0;
  for (const ingredient of recipe.ingredientCategories.flatMap((group) => group.ingredients)) {
    if (!(ingredient.amount > 0) || !ingredient.name.trim()) continue;
    const food = foods.get(ingredient);
    const grams = gramsOf(ingredient.amount, ingredient.unit, food ?? unweighable);
    const nutrition = food?.nutrition;
    const counts = grams !== null && !!nutrition && nutrition.kcal !== null;
    if (!counts && isSmallMeasure(ingredient.unit)) continue;
    total += 1;
    if (grams === null) continue;
    knownGrams += grams;
    if (!nutrition || nutrition.kcal === null) continue;
    counted += 1;
    countedGrams += grams;
    for (const key of nutrientKeys) sums[key] += ((nutrition[key] ?? 0) * grams) / 100;
  }
  // Divided rather than multiplied: 12 / 15 is exactly 0.8, 15 * 0.8 is a little more than 12
  if (total === 0 || counted / total < nutritionCoverage || countedGrams / knownGrams < nutritionCoverage) return null;
  const per = nutritionPer(recipe.amountsTo);
  const divisor = per === "recipe" ? 1 : recipe.amountsTo.amount;
  if (sums.kcal / divisor < minimumKcal) return null;
  const values = Object.fromEntries(nutrientKeys.map((key) => [key, roundValue(key, sums[key] / divisor)])) as Record<NutrientKey, number>;
  return { per, values, counted, total };
}

/** What a recipe answer says about its foods: each ingredient's food and the nutrition estimate */
export function recipeFoodFields(catalog: Catalog, recipe: RecipeForNutrition): Pick<Recipe, "ingredientFoods" | "nutrition"> {
  const links = linksOf(catalog, recipe);
  return { ingredientFoods: ingredientFoodsOf(catalog, recipe, links), nutrition: nutritionOf(catalog, recipe, links) };
}

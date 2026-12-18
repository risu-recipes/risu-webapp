import type { Ingredient, RecipeCategory } from "../../../models/recipe";
import { currentLanguage, i18n } from "../../../i18n/i18n";

/** An ingredient without amount shows as "to taste". */
export function hasNoAmount(ingredient: Pick<Ingredient, "amount">): boolean {
  return !ingredient.amount;
}

/** Named ingredients without an amount; unnamed rows are empty, not missing. */
export function findIngredientsWithoutAmount(ingredients: Ingredient[]): Ingredient[] {
  return ingredients.filter((i) => i.name && hasNoAmount(i));
}

/** One line on what was read from the import, e.g. "Read 3 ingredients and 1 step. Category Dinner matched." */
export function buildImportSummary(
  ingredientCount: number,
  stepCount: number,
  matched: Pick<RecipeCategory, "name">[]
): string {
  const summary = i18n.t("editor:import.summary", {
    ingredients: i18n.t("editor:import.ingredientCount", { count: ingredientCount }),
    steps: i18n.t("editor:import.stepCount", { count: stepCount }),
  });
  if (matched.length === 0) return summary;
  const names = new Intl.ListFormat(currentLanguage(), { type: "unit", style: "short" }).format(
    matched.map((c) => c.name)
  );
  const categories = i18n.t("editor:import.categoriesMatched", { count: matched.length, names });
  return `${summary} ${categories}`;
}

/** e.g. `"Salt" and "Pepper" have no amount. They will show as to taste.` */
export function buildMissingAmountWarning(names: string[]): string {
  // The language, not the regional locale: British English drops the serial comma
  const list = new Intl.ListFormat(currentLanguage(), { type: "conjunction" }).format(
    names.map((name) => i18n.t("editor:import.quotedName", { name }))
  );
  return i18n.t("editor:import.missingAmount", { count: names.length, names: list });
}

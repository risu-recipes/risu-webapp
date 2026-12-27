import type { JsonObject } from "../../../json";
import type { DraftIngredient, RecipeDraft } from "../recipeDraft";
import type { ImportFormatModule } from "./importFormat";
import { createGiveWay } from "../../../jobs/giveWay";
import { isObject, objects } from "../../../json";
import { emptyBundle, warn } from "../bundle";
import { addRecipe } from "../recipeDraft";

function isRecipe(value: unknown): value is JsonObject {
  return isObject(value) && typeof value.title === "string" && (Array.isArray(value.ingredientCategories) || Array.isArray(value.stepCategories)) && value.formatVersion === undefined;
}

function recipesOf(value: unknown): unknown[] | undefined {
  if (isRecipe(value)) {
    return [value];
  }
  return Array.isArray(value) && value.length > 0 && value.some(isRecipe) ? value : undefined;
}

function categoryNameOf(category: unknown): string[] {
  if (typeof category === "string") {
    return [category];
  }
  const name = isObject(category) ? (category.name ?? category.label) : undefined;
  return typeof name === "string" ? [name] : [];
}

/** An empty info does not hide a filled description */
const infoOf = ({ info, description }: JsonObject) => (typeof info === "string" && info.trim() === "" ? description : (info ?? description));

/** AIs may write `description` for `info`, `label` for a category name, as in the editor */
function draftOf(recipe: JsonObject): RecipeDraft {
  return {
    ...recipe,
    title: recipe.title,
    ingredientCategories: objects(recipe.ingredientCategories).map((group) => ({
      name: group.name,
      ingredients: objects(group.ingredients).map((ingredient): DraftIngredient => ({ ...ingredient, name: ingredient.name, info: infoOf(ingredient) })),
    })),
    stepCategories: objects(recipe.stepCategories).map((group) => ({ name: group.name, steps: objects(group.steps).map((step) => ({ ...step, text: step.text })) })),
    sources: objects(recipe.sources),
  };
}

/**
 * Lenient unlike the editor's `recipeSchema.ts`, so one bad recipe does not stop a file. Shared cases:
 * `testRecipeJson.ts`
 */
export const risuRecipes: ImportFormatModule = {
  id: "risu-recipes",
  detect: async (file) => !file.zip && recipesOf(await file.json()) !== undefined,
  read: async (file) => {
    const bundle = emptyBundle();
    const giveWay = createGiveWay();
    for (const entry of recipesOf(await file.json()) ?? []) {
      await giveWay();
      if (!isRecipe(entry)) {
        warn(bundle, "recipe_unreadable");
        continue;
      }
      // Category ids are per server; only names match
      const categories = (Array.isArray(entry.categories) ? entry.categories : []).flatMap(categoryNameOf).slice(0, 20);
      addRecipe(bundle, draftOf(entry), { categories, rating: entry.rating });
    }
    return bundle;
  },
};

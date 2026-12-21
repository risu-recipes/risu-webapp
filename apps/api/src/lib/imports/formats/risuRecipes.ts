import type { DraftIngredient, RecipeDraft } from "../recipeDraft";
import type { ImportFormatModule } from "./importFormat";
import { emptyBundle, warn } from "../bundle";
import { addRecipe } from "../recipeDraft";

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);

/** The shape of the editor's JSON import (and of the AI instructions): a title and ingredient or step groups */
function isRecipe(value: unknown): value is Json {
  return isObject(value) && typeof value.title === "string" && (Array.isArray(value.ingredientCategories) || Array.isArray(value.stepCategories)) && value.formatVersion === undefined;
}

function recipesOf(value: unknown): unknown[] | undefined {
  if (isRecipe(value)) {
    return [value];
  }
  return Array.isArray(value) && value.length > 0 && value.some(isRecipe) ? value : undefined;
}

const groups = (value: unknown): Json[] => (Array.isArray(value) ? value.filter(isObject) : []);

/** A category as a plain name, or as an object named by `name` or `label` */
function categoryNameOf(category: unknown): string[] {
  if (typeof category === "string") {
    return [category];
  }
  const name = isObject(category) ? (category.name ?? category.label) : undefined;
  return typeof name === "string" ? [name] : [];
}

/** Like the editor: an AI may write `description` for an ingredient's info, and a category may be named by `label` */
function draftOf(recipe: Json): RecipeDraft {
  return {
    ...recipe,
    title: recipe.title,
    ingredientCategories: groups(recipe.ingredientCategories).map((group) => ({
      name: group.name,
      ingredients: groups(group.ingredients).map((ingredient): DraftIngredient => ({ ...ingredient, name: ingredient.name, info: ingredient.info ?? ingredient.description })),
    })),
    stepCategories: groups(recipe.stepCategories).map((group) => ({ name: group.name, steps: groups(group.steps).map((step) => ({ ...step, text: step.text })) })),
    sources: groups(recipe.sources),
  };
}

/** One recipe or a list of recipes as JSON, in the format of the recipe editor's import */
export const risuRecipes: ImportFormatModule = {
  id: "risu-recipes",
  detect: async (file) => !file.zip && recipesOf(await file.json()) !== undefined,
  read: async (file) => {
    const bundle = emptyBundle();
    for (const entry of recipesOf(await file.json()) ?? []) {
      if (!isRecipe(entry)) {
        warn(bundle, "recipe_unreadable");
        continue;
      }
      // Ids of categories belong to the server the JSON came from; only names can be matched here
      const categories = (Array.isArray(entry.categories) ? entry.categories : []).flatMap(categoryNameOf).slice(0, 20);
      addRecipe(bundle, draftOf(entry), { categories, rating: entry.rating });
    }
    return bundle;
  },
};

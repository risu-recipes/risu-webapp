import type { FoodContent } from "@risu/shared/foods/contents";
import type { Ingredient, RecipeInput } from "@risu/shared/recipe";
import type { Catalog } from "./catalog";
import { sortContents } from "@risu/shared/foods/contents";
import { foodLinkOf, matchedFoodOf } from "@risu/shared/foods/linkRules";

/** A chosen food stands for the one the name was matched to; other foods in the name still count */
export function contentsOfIngredient(catalog: Catalog, ingredient: Ingredient, language: string): readonly FoodContent[] {
  const link = foodLinkOf(catalog, ingredient, language);
  const replaced = link.kind === "chosen" ? { chosen: link.food.id, matched: matchedFoodOf(catalog, ingredient, language)?.food.id } : undefined;
  return catalog.readContents(ingredient.name, language, replaced);
}

export function contentsOfRecipe(catalog: Catalog, recipe: Pick<RecipeInput, "language" | "ingredientCategories">): FoodContent[] {
  return sortContents(recipe.ingredientCategories.flatMap((group) => group.ingredients.flatMap((ingredient) => contentsOfIngredient(catalog, ingredient, recipe.language))));
}

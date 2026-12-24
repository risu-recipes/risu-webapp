import type { FoodNameEntry } from "@risu/shared/foods/foodApi";
import type { FoodIndex, MatchedLine, FoodLink as SharedFoodLink } from "@risu/shared/foods/linkRules";
import type { FoodSuggestion } from "@risu/shared/foods/search";
import type { TFunction } from "i18next";
import type { Ingredient } from "../../../../models/recipe";
import { foodLinkOf } from "@risu/shared/foods/linkRules";
import { foodNameIn, searchFoods, searchNameAndWords } from "@risu/shared/foods/search";
import { noFood } from "@risu/shared/recipe";

/** How an ingredient is linked: chosen by the user, matched by its name, set to no food, or not linked */
export type FoodLink = SharedFoodLink<FoodNameEntry>;

/** The ingredient's link as the server will see it (see `foodLinkOf`); without the list only "No food" shows */
export function linkOf(foods: FoodIndex<FoodNameEntry> | null, ingredient: MatchedLine & Pick<Ingredient, "food">, language: string): FoodLink {
  if (!foods) return ingredient.food === noFood ? { kind: "none" } : { kind: "unlinked" };
  return foodLinkOf(foods, ingredient, language);
}

/** The food the ingredient is linked to, chosen or matched */
export const linkedFoodOf = (link: FoodLink): FoodNameEntry | null => (link.kind === "chosen" || link.kind === "matched" ? link.food : null);

/** "Food: Red onion", "Food: none" or "Choose food": the label of the picture and of the row in the ingredient's sheet */
export function foodLabel(link: FoodLink, language: string, t: TFunction<"editor">): string {
  const food = linkedFoodOf(link);
  if (food) return t("food.of", { name: foodNameIn(food, language) });
  return link.kind === "none" ? t("food.none") : t("food.choose");
}

export const maxSuggestions = 6;

const usesOf = (food: FoodNameEntry) => food.uses;

/** Suggestions while typing: only for an ingredient the user has not linked by hand, at most six */
export function suggestionsFor(foods: FoodIndex<FoodNameEntry> | null, ingredient: Pick<Ingredient, "name" | "food">, language: string): FoodSuggestion<FoodNameEntry>[] {
  if (!foods || ingredient.food !== undefined) return [];
  return searchFoods(foods.foods, ingredient.name, { language, limit: maxSuggestions, usesOf });
}

/**
 * The options of the food sheet without a search: the current food, its parent and the other foods of that family
 * ("Red onion", "Onion", "Shallot"), then the foods the name suggests
 */
export function sheetOptionsFor(foods: FoodIndex<FoodNameEntry>, ingredient: Pick<Ingredient, "name">, language: string, current: FoodNameEntry | null): FoodSuggestion<FoodNameEntry>[] {
  const options = new Map<string, FoodSuggestion<FoodNameEntry>>();
  const add = (food: FoodNameEntry | undefined, alsoKnownAs?: string) => {
    if (food && !options.has(food.id)) options.set(food.id, alsoKnownAs ? { food, alsoKnownAs } : { food });
  };
  add(current ?? undefined);
  const family = current ? current.parent ?? current.id : undefined;
  if (family) {
    add(foods.byId.get(family));
    for (const food of foods.foods) {
      if (food.parent === family) add(food);
    }
  }
  for (const suggestion of searchNameAndWords(foods.foods, ingredient.name, { language, limit: maxSuggestions, usesOf })) add(suggestion.food, suggestion.alsoKnownAs);
  return [...options.values()].slice(0, maxSuggestions);
}

/** Search results of the food sheet */
export function sheetSearch(foods: FoodIndex<FoodNameEntry>, text: string, language: string): FoodSuggestion<FoodNameEntry>[] {
  return searchFoods(foods.foods, text, { language, limit: 20, usesOf });
}

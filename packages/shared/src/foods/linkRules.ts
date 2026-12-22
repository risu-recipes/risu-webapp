import type { FoodNameEntry, FoodNamesList } from "./foodApi";
import type { FoodMatcher, MatchableFood } from "./matcher";
import { noFood } from "../recipe";
import { createFoodMatcher } from "./matcher";
import { foldText } from "./normalize";

/** An ingredient's `food`: left out = matched automatically, a food id = chosen, "none" = no food */
export type FoodChoice = string | undefined;

/** A food list to link with: the foods by id and a matcher built from them */
export interface FoodLookup<T extends MatchableFood> {
  byId: ReadonlyMap<string, T>;
  matcher: FoodMatcher;
  /** The id a chosen food has now (the server knows old ids of merged foods); the id itself without it */
  resolveId?: (id: string) => string;
}

/** The food list with its matcher, built once: the server's catalog, and the list the recipe editor loads */
export interface FoodIndex<T extends MatchableFood> extends FoodLookup<T> {
  foods: T[];
  byId: Map<string, T>;
}

export function foodIndexOf(list: FoodNamesList): FoodIndex<FoodNameEntry> {
  return { foods: list.foods, byId: new Map(list.foods.map((food) => [food.id, food])), matcher: createFoodMatcher(list.foods, list.ambiguous, list.hints) };
}

/** What matching looks at: the name, and the amount and unit, which decide what some words mean ("2 peppers") */
export interface MatchedLine {
  name: string;
  amount?: number;
  unit?: string;
}

/** An ingredient (or a shopping list item) as linking sees it: its line and its `food` choice */
export interface LinkableLine extends MatchedLine {
  food?: FoodChoice;
}

/** How an ingredient is linked: chosen by the user, matched by its name, set to no food, or not linked */
export type FoodLink<T> = { kind: "chosen"; food: T } | { kind: "matched"; food: T; spelling: string } | { kind: "none" } | { kind: "unlinked" };

/** The food a line matches on its own, if any */
export function matchedFoodOf<T extends MatchableFood>(foods: FoodLookup<T>, line: MatchedLine, language: string | undefined): { food: T; spelling: string } | null {
  const match = foods.matcher.match(line.name, language, { amount: line.amount, unit: line.unit });
  const food = match && foods.byId.get(match.foodId);
  return food && match ? { food, spelling: match.spelling } : null;
}

/**
 * Which food an ingredient is, the one rule for the server and the editor: "none" is no food, a chosen food while the
 * list has it, else the food its name matches in the recipe's language. A chosen food the list no longer has counts
 * as automatic.
 */
export function foodLinkOf<T extends MatchableFood>(foods: FoodLookup<T>, ingredient: LinkableLine, language: string | undefined): FoodLink<T> {
  if (ingredient.food === noFood) return { kind: "none" };
  const chosen = ingredient.food === undefined ? undefined : foods.byId.get(foods.resolveId?.(ingredient.food) ?? ingredient.food);
  if (chosen) return { kind: "chosen", food: chosen };
  const matched = matchedFoodOf(foods, ingredient, language);
  return matched ? { kind: "matched", ...matched } : { kind: "unlinked" };
}

/** The ingredient's food (see `foodLinkOf`) and whether it was chosen; null without one */
export function foodOfIngredient<T extends MatchableFood>(foods: FoodLookup<T>, ingredient: LinkableLine, language: string | undefined): { food: T; chosen: boolean } | null {
  const link = foodLinkOf(foods, ingredient, language);
  return link.kind === "chosen" || link.kind === "matched" ? { food: link.food, chosen: link.kind === "chosen" } : null;
}

/** The `food` to store when a food is picked: nothing when the line matches it anyway, so the recipe follows later list changes */
export function foodChoiceFor<T extends MatchableFood>(foods: FoodLookup<T>, line: MatchedLine, language: string | undefined, foodId: string): FoodChoice {
  return matchedFoodOf(foods, line, language)?.food.id === foodId ? undefined : foodId;
}

/** The ingredient with its `food` set, or without one for automatic matching */
export function withFood<I extends { food?: FoodChoice }>(ingredient: I, food: FoodChoice): I {
  const { food: _old, ...rest } = ingredient;
  return (food === undefined ? rest : { ...rest, food }) as I;
}

/** The named ingredients of a recipe that link to no food and were not set to "No food" */
export function unlinkedIngredientsOf<I extends LinkableLine, T extends MatchableFood>(foods: FoodLookup<T>, recipe: { language: string; ingredientCategories: { ingredients: I[] }[] }): I[] {
  return recipe.ingredientCategories.flatMap((group) => group.ingredients).filter((ingredient) => ingredient.name.trim() && foodLinkOf(foods, ingredient, recipe.language).kind === "unlinked");
}

const compact = (text: string) => foldText(text).replace(/\s+/g, " ").trim();

/**
 * What an ingredient's `food` becomes when its name changes from `before` to `after`. A choice (a food or "No food")
 * stays while the name only grows ("Red onion" -> "Red onion, chopped") or still mentions one of the chosen food's
 * names or spellings; once it no longer does (the name was deleted or replaced), the ingredient goes back to
 * automatic matching and suggestions show again.
 */
export function foodAfterRename(food: FoodChoice, before: string, after: string, matcher: Pick<FoodMatcher, "mentions">): FoodChoice {
  if (food === undefined || !after.trim()) return undefined;
  if (food !== noFood && matcher.mentions(after, food)) return food;
  return compact(after).includes(compact(before)) ? food : undefined;
}

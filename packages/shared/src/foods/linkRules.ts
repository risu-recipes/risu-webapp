import type { FoodNameEntry, FoodNamesList } from "./foodApi";
import type { FoodMatcher, MatchableFood } from "./matcher";
import { noFood } from "../recipe";
import { foldText } from "../text";
import { createFoodMatcher } from "./matcher";

/** Unset means matched automatically, "none" means no food, anything else is the id of a chosen food */
export type FoodChoice = string | undefined;

export interface FoodLookup<T extends MatchableFood> {
  byId: ReadonlyMap<string, T>;
  matcher: FoodMatcher;
  /** Maps a merged food's old id to the current one */
  resolveId?: (id: string) => string;
}

/** Holds the food list with its matcher, so the matcher is built only once */
export interface FoodIndex<T extends MatchableFood> extends FoodLookup<T> {
  foods: T[];
  byId: Map<string, T>;
}

export function foodIndexOf(list: FoodNamesList): FoodIndex<FoodNameEntry> {
  return { foods: list.foods, byId: new Map(list.foods.map((food) => [food.id, food])), matcher: createFoodMatcher(list.foods, list.ambiguous, list.hints) };
}

/** Amount and unit decide what some words mean */
export interface MatchedLine {
  name: string;
  amount?: number;
  unit?: string;
}

/** Ingredient or shopping item */
export interface LinkableLine extends MatchedLine {
  food?: FoodChoice;
}

export type FoodLink<T> = { kind: "chosen"; food: T } | { kind: "matched"; food: T; spelling: string } | { kind: "none" } | { kind: "unlinked" };

export function matchedFoodOf<T extends MatchableFood>(foods: FoodLookup<T>, line: MatchedLine, language: string | undefined): { food: T; spelling: string } | null {
  const match = foods.matcher.match(line.name, language, { amount: line.amount, unit: line.unit });
  const food = match && foods.byId.get(match.foodId);
  return food && match ? { food, spelling: match.spelling } : null;
}

/** Shared by server and editor. A chosen food no longer listed counts as automatic. */
export function foodLinkOf<T extends MatchableFood>(foods: FoodLookup<T>, ingredient: LinkableLine, language: string | undefined): FoodLink<T> {
  if (ingredient.food === noFood) return { kind: "none" };
  const chosen = ingredient.food === undefined ? undefined : foods.byId.get(foods.resolveId?.(ingredient.food) ?? ingredient.food);
  if (chosen) return { kind: "chosen", food: chosen };
  const matched = matchedFoodOf(foods, ingredient, language);
  return matched ? { kind: "matched", ...matched } : { kind: "unlinked" };
}

export function foodOfIngredient<T extends MatchableFood>(foods: FoodLookup<T>, ingredient: LinkableLine, language: string | undefined): { food: T; chosen: boolean } | null {
  const link = foodLinkOf(foods, ingredient, language);
  return link.kind === "chosen" || link.kind === "matched" ? { food: link.food, chosen: link.kind === "chosen" } : null;
}

/** Stores nothing if the line matches it anyway, so it follows later list changes */
export function foodChoiceFor<T extends MatchableFood>(foods: FoodLookup<T>, line: MatchedLine, language: string | undefined, foodId: string): FoodChoice {
  return matchedFoodOf(foods, line, language)?.food.id === foodId ? undefined : foodId;
}

export function withFood<I extends { food?: FoodChoice }>(ingredient: I, food: FoodChoice): I {
  const { food: _old, ...rest } = ingredient;
  return (food === undefined ? rest : { ...rest, food }) as I;
}

/** Excludes those set to "No food" */
export function unlinkedIngredientsOf<I extends LinkableLine, T extends MatchableFood>(foods: FoodLookup<T>, recipe: { language: string; ingredientCategories: { ingredients: I[] }[] }): I[] {
  return recipe.ingredientCategories.flatMap((group) => group.ingredients).filter((ingredient) => ingredient.name.trim() && foodLinkOf(foods, ingredient, recipe.language).kind === "unlinked");
}

const compact = (text: string) => foldText(text).replace(/\s+/g, " ").trim();

/** A choice stays while the name only grows or still mentions the chosen food; else back to automatic */
export function foodAfterRename(food: FoodChoice, before: string, after: string, matcher: Pick<FoodMatcher, "mentions">): FoodChoice {
  if (food === undefined || !after.trim()) return undefined;
  if (food !== noFood && matcher.mentions(after, food)) return food;
  return compact(after).includes(compact(before)) ? food : undefined;
}

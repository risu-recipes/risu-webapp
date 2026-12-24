import type { RecipeOverview } from "@/models/recipe";
import { compareNames } from "@/utils/compareNames";
import { shownRating } from "@/utils/recipeUtils/library";
import { getTotalTime } from "@/utils/recipeUtils/recipeHelpers";

/** The sorts of the own library; `createdOn` is the name links carry */
export const RECIPE_SORT_TYPES = ["createdOn", "title", "difficulty", "rating", "prepTime", "cookingTime", "totalTime"] as const;

export type RecipeSortType = (typeof RECIPE_SORT_TYPES)[number];

export interface SortConfig {
  type: RecipeSortType;
  /** true for ascending */
  direction: boolean;
}

type Compare = (a: RecipeOverview, b: RecipeOverview, viewerId?: string) => number;

const byNumber = (value: (recipe: RecipeOverview, viewerId?: string) => number): Compare =>
  (a, b, viewerId) => value(a, viewerId) - value(b, viewerId);

/** Sorts whose 0 means "not set": those recipes go last in both directions, as nothing is known about them */
const ZERO_IS_UNSET: Partial<Record<RecipeSortType, (recipe: RecipeOverview) => number>> = {
  difficulty: (recipe) => recipe.difficulty,
  prepTime: (recipe) => recipe.prepTime,
  cookingTime: (recipe) => recipe.cookingTime,
  totalTime: getTotalTime,
};

const COMPARE: Record<RecipeSortType, Compare> = {
  createdOn: byNumber((recipe) => Date.parse(recipe.createdAt)),
  title: (a, b) => compareNames(a.title, b.title),
  difficulty: byNumber((recipe) => recipe.difficulty),
  // What the card shows: the own rating on own recipes, the community's on others'
  rating: byNumber((recipe, viewerId) => shownRating(recipe, viewerId) ?? 0),
  prepTime: byNumber((recipe) => recipe.prepTime),
  cookingTime: byNumber((recipe) => recipe.cookingTime),
  totalTime: byNumber(getTotalTime),
};

export function sortRecipesByType(a: RecipeOverview, b: RecipeOverview, sort: SortConfig, viewerId?: string): number {
  const value = ZERO_IS_UNSET[sort.type];
  if (value && (value(a) === 0) !== (value(b) === 0)) return value(a) === 0 ? 1 : -1;
  return COMPARE[sort.type](a, b, viewerId) * (sort.direction ? 1 : -1);
}

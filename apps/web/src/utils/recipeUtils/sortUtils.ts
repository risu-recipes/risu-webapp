import type { RecipeOverview } from "../../models/recipe";
import { shownRating } from "./library";
import { getTotalTime } from "./recipeHelpers";

export enum RecipeSortTypes {
  id = "id",
  createdOn = "createdOn",
  title = "title",
  difficulty = "difficulty",
  rating = "rating",
  prepTime = "prepTime",
  cookingTime = "cookingTime",
  totalTime = "totalTime"
}

/** The recipe field each sort type reads; `createdOn` is kept as the name in links */
const SORT_FIELDS = {
  [RecipeSortTypes.id]: "id",
  [RecipeSortTypes.createdOn]: "createdAt",
  [RecipeSortTypes.title]: "title",
  [RecipeSortTypes.difficulty]: "difficulty",
  [RecipeSortTypes.rating]: "rating",
  [RecipeSortTypes.prepTime]: "prepTime",
  [RecipeSortTypes.cookingTime]: "cookingTime",
  [RecipeSortTypes.totalTime]: "totalTime",
} as const satisfies Record<RecipeSortTypes, keyof RecipeOverview>;

export interface SortConfig {
  type: RecipeSortTypes;
  direction: boolean;
}

export function sortRecipesByType(
  recipeA: RecipeOverview,
  recipeB: RecipeOverview,
  sortConfig: SortConfig,
  viewerId?: string
): number {
  let valueA;
  let valueB;
  if (sortConfig.type === RecipeSortTypes.totalTime) {
    valueA = getTotalTime(recipeA);
    valueB = getTotalTime(recipeB);
  } else if (sortConfig.type === RecipeSortTypes.rating) {
    // What the card shows: the own rating on own recipes, the community's on others'
    valueA = shownRating(recipeA, viewerId) ?? 0;
    valueB = shownRating(recipeB, viewerId) ?? 0;
  } else {
    const field = SORT_FIELDS[sortConfig.type];
    valueA = recipeA[field] ?? 0;
    valueB = recipeB[field] ?? 0;
  }
  const dir = sortConfig.direction ? 1 : -1;

  if (valueA === undefined || valueB === undefined) {
    return 0; // If either of the values is undefined, consider them equal
  }

  if (sortConfig.type === RecipeSortTypes.createdOn) {
    // If both values are Date objects, compare them directly
    return (new Date(valueA).getTime() - new Date(valueB).getTime()) * dir;
  } else if (typeof valueA === "string" && typeof valueB === "string") {
    // If both values are strings, do a string comparison
    return valueA.localeCompare(valueB) * dir;
  } else if (typeof valueA === "number" && typeof valueB === "number") {
    // If both values are numbers, do a numeric comparison
    return (valueA - valueB) * dir;
  } else {
    // If types are different, prioritize strings over numbers
    return (typeof valueA === "string" ? -1 : 1) * dir;
  }
}

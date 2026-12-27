import { difficultyLevels } from "@risu/shared/recipe";

export const TIME_FILTERS = ["any", "30", "60"] as const;
export const DIFFICULTY_FILTERS = ["any", ...difficultyLevels] as const;

/** "any" or the maximum total time in minutes. */
export type TimeFilter = (typeof TIME_FILTERS)[number];
export type DifficultyFilter = (typeof DIFFICULTY_FILTERS)[number];

/** The filters of the recipe list and of Discover by what the cards show about a recipe */
export interface RecipeFactFilter {
  time: TimeFilter;
  difficulty: DifficultyFilter;
}

/** Both have the same names in the address of every page; anything unknown is "any" */
export function parseRecipeFactFilter(params: URLSearchParams): RecipeFactFilter {
  return {
    time: TIME_FILTERS.find((time) => time === params.get("time")) ?? "any",
    difficulty: DIFFICULTY_FILTERS.find((difficulty) => difficulty === params.get("difficulty")) ?? "any",
  };
}

export function setRecipeFactParams(params: URLSearchParams, { time, difficulty }: RecipeFactFilter): void {
  if (time !== "any") params.set("time", time);
  if (difficulty !== "any") params.set("difficulty", difficulty);
}

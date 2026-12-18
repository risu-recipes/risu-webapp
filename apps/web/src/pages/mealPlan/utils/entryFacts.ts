import type { MealPlanEntry } from "@risu/shared/mealPlan";
import { difficultyLabel, formatDuration } from "../../../utils/recipeUtils/recipeLabels";

/** "30 min · Easy" for an entry with a recipe; undefined for a text or a recipe that is gone */
export function entryFacts(entry: Pick<MealPlanEntry, "recipe">): string | undefined {
  if (!entry.recipe) return undefined;
  const { totalTime, difficulty } = entry.recipe;
  return [totalTime > 0 ? formatDuration(totalTime) : undefined, difficulty > 0 ? difficultyLabel(difficulty) : undefined].filter(Boolean).join(" · ") || undefined;
}

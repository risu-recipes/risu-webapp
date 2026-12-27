import { readRecord, removeStored, writeJson } from "../deviceStorage";

export interface RecipeProgress {
  /** Flat index of the current step across all step groups. */
  current: number;
  /** Flat indices of the steps marked as done. */
  done: number[];
  /** Servings multiplier, shared with cooking mode. */
  amountMultiplier: number;
}

const storageKey = "risu.stepProgress";

export const defaultRecipeProgress: RecipeProgress = {
  current: 0,
  done: [],
  amountMultiplier: 1,
};

export function setRecipeStepProgress(
  recipeId: string,
  progress: RecipeProgress
) {
  writeJson(storageKey, { ...readRecord(storageKey), [recipeId]: progress });
}

export function getRecipeStepProgress(recipeId: string): RecipeProgress {
  const stored = readRecord<RecipeProgress>(storageKey)[recipeId];
  if (!stored || !Array.isArray(stored.done)) return defaultRecipeProgress;
  return { ...defaultRecipeProgress, ...stored };
}

export function clearStepProgress() {
  removeStored(storageKey);
}

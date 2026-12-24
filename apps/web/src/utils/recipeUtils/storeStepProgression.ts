import { readRecord, removeStored, writeJson } from "../deviceStorage";

export interface RecipeProgress {
  /** Flat index of the current step across all step groups. */
  current: number;
  /** Flat indices of the steps marked as done. */
  done: number[];
  /** Servings multiplier, shared with cooking mode. */
  amountMultiplier: number;
}

/** The progress by recipe id */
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

/** Forgets the progress of every recipe on this device; for sign-out */
export function clearStepProgress() {
  removeStored(storageKey);
}

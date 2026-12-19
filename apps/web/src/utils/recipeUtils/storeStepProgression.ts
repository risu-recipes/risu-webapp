export interface RecipeProgress {
  /** Flat index of the current step across all step groups. */
  current: number;
  /** Flat indices of the steps marked as done. */
  done: number[];
  /** Servings multiplier, shared with cooking mode. */
  amountMultiplier: number;
}

interface StoredProgress {
  [recipeId: string]: RecipeProgress;
}

const StepProgressKey = "RecipeProgression";

export const defaultRecipeProgress: RecipeProgress = {
  current: 0,
  done: [],
  amountMultiplier: 1,
};

function readStoredProgress(): StoredProgress {
  try {
    return JSON.parse(localStorage.getItem(StepProgressKey) ?? "{}");
  } catch {
    return {};
  }
}

export function setRecipeStepProgress(
  recipeId: string,
  progress: RecipeProgress
) {
  const stepProgress = readStoredProgress();
  stepProgress[recipeId] = progress;
  localStorage.setItem(StepProgressKey, JSON.stringify(stepProgress));
}

export function getRecipeStepProgress(recipeId: string): RecipeProgress {
  const stored = readStoredProgress()[recipeId];
  if (!stored || !Array.isArray(stored.done)) return defaultRecipeProgress;
  return { ...defaultRecipeProgress, ...stored };
}

/** Forgets the progress of every recipe on this device; for sign-out */
export function clearStepProgress() {
  localStorage.removeItem(StepProgressKey);
}

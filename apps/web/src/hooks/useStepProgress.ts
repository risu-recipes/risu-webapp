import type {
  RecipeProgress,
} from "../utils/recipeUtils/storeStepProgression";
import { useCallback, useState } from "react";
import { clampStepIndex } from "../utils/recipeUtils/stepUtils";
import {
  getRecipeStepProgress,
  setRecipeStepProgress,
} from "../utils/recipeUtils/storeStepProgression";

export interface StepProgress extends RecipeProgress {
  /** `undone` is a step to unmark on the way (the last one, from the finished screen) */
  goTo: (index: number, undone?: number) => void;
  complete: (index: number, stepCount: number) => void;
  back: (index: number) => void;
  undo: (index: number) => void;
  reset: () => void;
  setAmountMultiplier: (amountMultiplier: number) => void;
}

/** Kept on the device */
export function useStepProgress(recipeId: string): StepProgress {
  const [stored, setStored] = useState(() => ({
    recipeId,
    progress: getRecipeStepProgress(recipeId),
  }));
  if (stored.recipeId !== recipeId) {
    setStored({ recipeId, progress: getRecipeStepProgress(recipeId) });
  }
  const { progress } = stored;

  const update = useCallback(
    (patch: Partial<RecipeProgress>) => {
      const next = { ...progress, ...patch };
      setStored({ recipeId, progress: next });
      setRecipeStepProgress(recipeId, next);
    },
    [progress, recipeId]
  );

  const goTo = (current: number, undone?: number) =>
    update(undone === undefined ? { current } : { current, done: progress.done.filter((step) => step !== undone) });

  const complete = (index: number, stepCount: number) =>
    update({
      current: clampStepIndex(index + 1, stepCount),
      done: [...new Set([...progress.done, index])],
    });

  const back = (index: number) => {
    const previous = Math.max(index - 1, 0);
    update({
      current: previous,
      done: progress.done.filter((step) => step !== previous),
    });
  };

  const undo = (index: number) =>
    update({
      current: index,
      done: progress.done.filter((step) => step !== index),
    });

  const reset = () => update({ current: 0, done: [] });

  const setAmountMultiplier = (amountMultiplier: number) =>
    update({ amountMultiplier });

  return { ...progress, goTo, complete, back, undo, reset, setAmountMultiplier };
}

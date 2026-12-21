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
  /** Goes to a step; `undone` is a step marked as not done again on the way (the last one, from the finished screen). */
  goTo: (index: number, undone?: number) => void;
  /** Marks the step as done and moves on to the next one. */
  complete: (index: number, stepCount: number) => void;
  /** Moves back one step and un-does it. */
  back: (index: number) => void;
  /** Marks a done step as not done again, staying on it. */
  undo: (index: number) => void;
  /** Marks all steps as not done and goes back to the first one. */
  reset: () => void;
  setAmountMultiplier: (amountMultiplier: number) => void;
}

/** Step progress and servings multiplier of a recipe, persisted in localStorage. */
export function useStepProgress(recipeId: string): StepProgress {
  const [stored, setStored] = useState(() => ({
    recipeId,
    progress: getRecipeStepProgress(recipeId),
  }));
  // Read the stored progress again when the hook is used for another recipe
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

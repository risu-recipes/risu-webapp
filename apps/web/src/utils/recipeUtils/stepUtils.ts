import type { Ingredient, Recipe, Step, StepCategory } from "@/models/recipe";
import { getAllIngredients } from "./recipeHelpers";

export interface FlatStep {
  group: string;
  step: Step;
}

export function flattenSteps(recipe: Recipe): FlatStep[] {
  return recipe.stepCategories.flatMap((category) =>
    category.steps.map((step) => ({ group: category.name, step }))
  );
}

export function getGroupOffsets(stepCategories: StepCategory[]): number[] {
  let offset = 0;
  return stepCategories.map((category) => {
    const start = offset;
    offset += category.steps.length;
    return start;
  });
}

/** The first group's index 0 is not included; empty groups are skipped */
export function getGroupStarts(stepCategories: StepCategory[]): Set<number> {
  const offsets = getGroupOffsets(stepCategories);
  return new Set(
    offsets.filter((offset, index) => offset > 0 && stepCategories[index].steps.length > 0)
  );
}

export function clampStepIndex(index: number, stepCount: number): number {
  return Math.max(0, Math.min(index, stepCount - 1));
}

export function isCookingFinished(done: number[], stepCount: number): boolean {
  return stepCount > 0 && Array.from({ length: stepCount }, (_, index) => index).every((index) => done.includes(index));
}

export type StepState = "done" | "current" | "upcoming";

/** Done wins over current, so a step that was completed and revisited shows as done. */
export function getStepState(
  index: number,
  progress: { current: number; done: number[] }
): StepState {
  if (progress.done.includes(index)) return "done";
  return progress.current === index ? "current" : "upcoming";
}

export function isSegmentFilled(
  index: number,
  progress: { current: number; done: number[] }
): boolean {
  return index <= progress.current || progress.done.includes(index);
}

export function getStepIngredients(step: Step, recipe?: Recipe): Ingredient[] {
  if (!recipe) {
    return [];
  }
  const allIngredients = getAllIngredients(recipe);
  return step.ingredientRefs
    .map((ingredientRef) =>
      allIngredients.find((ingredient) => ingredient.id === ingredientRef)
    )
    .filter((ingredient) => ingredient !== undefined);
}

import type { Recipe, StepCategory } from "../../models/recipe";
import { describe, expect, it } from "vitest";
import { makeRecipe } from "../../test/recipeFixtures";
import {
  clampStepIndex,
  flattenSteps,
  getGroupOffsets,
  getGroupStarts,
  getStepIngredients,
  getStepState,
  isCookingFinished,
  isSegmentFilled,
} from "./stepUtils";

const step = (text: string, ingredientRefs: string[] = []) => ({ id: text, text, ingredientRefs });
const stepCategories: StepCategory[] = [
  { name: "Dough", steps: [step("Mix", ["flour"]), step("Rest")] },
  { name: "Empty", steps: [] },
  { name: "Bake", steps: [step("Bake", ["missing", "salt", "flour"])] },
];
const recipe: Recipe = {
  ...makeRecipe(),
  stepCategories,
  ingredientCategories: [
    { name: "A", ingredients: [{ id: "flour", name: "Flour", amount: 1, unit: "" }] },
    { name: "B", ingredients: [{ id: "salt", name: "Salt", amount: 1, unit: "" }] },
  ],
};

describe("flattenSteps", () => {
  it("lists steps in order with their group name", () => {
    expect(flattenSteps(recipe).map(({ group, step }) => [group, step.text])).toEqual([
      ["Dough", "Mix"],
      ["Dough", "Rest"],
      ["Bake", "Bake"],
    ]);
  });

  it("is empty without steps", () => {
    expect(flattenSteps({ ...recipe, stepCategories: [] })).toEqual([]);
  });
});

describe("getGroupStarts", () => {
  it("marks where a later group begins, skipping empty groups", () => {
    expect([...getGroupStarts(stepCategories)]).toEqual([2]);
  });

  it("marks nothing for a single group or no steps", () => {
    expect(getGroupStarts([stepCategories[0]]).size).toBe(0);
    expect(getGroupStarts([]).size).toBe(0);
    expect(getGroupStarts([{ name: "Empty", steps: [] }, stepCategories[0]]).size).toBe(0);
  });
});

describe("getGroupOffsets", () => {
  it("is the flat index of each group's first step", () => {
    expect(getGroupOffsets(stepCategories)).toEqual([0, 2, 2]);
    expect(getGroupOffsets([])).toEqual([]);
  });

  it("matches the position of the first step in flattenSteps", () => {
    const flat = flattenSteps(recipe);
    const offsets = getGroupOffsets(stepCategories);
    expect(flat[offsets[2]].group).toBe("Bake");
  });
});

describe("isCookingFinished", () => {
  it("is true only when every step is done", () => {
    expect(isCookingFinished([0, 1, 2], 3)).toBe(true);
    expect(isCookingFinished([2, 0, 1], 3)).toBe(true);
    expect(isCookingFinished([0, 2], 3)).toBe(false);
    expect(isCookingFinished([], 0)).toBe(false);
  });
});

describe("clampStepIndex", () => {
  it("keeps valid indices", () => {
    expect(clampStepIndex(1, 3)).toBe(1);
  });

  it("caps at the last step and floors at the first", () => {
    expect(clampStepIndex(5, 3)).toBe(2);
    expect(clampStepIndex(-2, 3)).toBe(0);
  });

  it("returns 0 when there are no steps", () => {
    expect(clampStepIndex(0, 0)).toBe(0);
    expect(clampStepIndex(4, 0)).toBe(0);
  });
});

describe("getStepState", () => {
  const progress = { current: 1, done: [0, 1] };

  it("reports done, current and upcoming", () => {
    expect(getStepState(0, progress)).toBe("done");
    expect(getStepState(2, { current: 2, done: [0] })).toBe("current");
    expect(getStepState(3, { current: 2, done: [0] })).toBe("upcoming");
  });

  it("lets done win over current", () => {
    expect(getStepState(1, progress)).toBe("done");
  });
});

describe("isSegmentFilled", () => {
  it("fills everything up to the current step", () => {
    const progress = { current: 2, done: [] };
    expect([0, 1, 2, 3].map((i) => isSegmentFilled(i, progress))).toEqual([
      true,
      true,
      true,
      false,
    ]);
  });

  it("fills done steps ahead of the current one", () => {
    expect(isSegmentFilled(4, { current: 1, done: [4] })).toBe(true);
  });
});

describe("getStepIngredients", () => {
  it("returns the referenced ingredients in reference order, skipping unknown ids", () => {
    const ingredients = getStepIngredients(stepCategories[2].steps[0], recipe);
    expect(ingredients.map((i) => i.id)).toEqual(["salt", "flour"]);
  });

  it("is empty without a recipe", () => {
    expect(getStepIngredients(step("x", ["flour"]))).toEqual([]);
  });
});

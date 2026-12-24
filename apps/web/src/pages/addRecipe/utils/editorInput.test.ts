import type { Ingredient } from "../../../models/recipe";
import { describe, expect, it, vi } from "vitest";
import { difficultyLevel } from "../../../utils/recipeUtils/recipeLabels";
import {
  changedRefs,
  getDisabledMoves,
  handleRowEnter,
  ingredientLabel,
  ingredientNamesOf,
  levelDifficulty,
  minutesToSeconds,
  nextRating,
  numberOrZero,
  sameIngredientNames,
  secondsToMinutes,
} from "./editorInput";

const ingredient = (id: string, name: string): Ingredient => ({
  id,
  name,
  amount: 1,
  unit: "",
});

const enter = (patch: Partial<Parameters<typeof handleRowEnter>[0]> = {}) => ({
  key: "Enter",
  shiftKey: false,
  ctrlKey: false,
  metaKey: false,
  preventDefault: vi.fn(),
  ...patch,
});

describe("handleRowEnter", () => {
  it("adds a row on Enter in the last row and keeps the form from submitting", () => {
    const event = enter();
    const onAdd = vi.fn();
    handleRowEnter(event, true, onAdd);
    expect(event.preventDefault).toHaveBeenCalled();
    expect(onAdd).toHaveBeenCalledTimes(1);
  });

  it("only blocks the submit in other rows", () => {
    const event = enter();
    const onAdd = vi.fn();
    handleRowEnter(event, false, onAdd);
    expect(event.preventDefault).toHaveBeenCalled();
    expect(onAdd).not.toHaveBeenCalled();
  });

  it("ignores other keys", () => {
    const event = enter({ key: "a" });
    const onAdd = vi.fn();
    handleRowEnter(event, true, onAdd);
    expect(event.preventDefault).not.toHaveBeenCalled();
    expect(onAdd).not.toHaveBeenCalled();
  });

  it.each(["shiftKey", "ctrlKey", "metaKey"] as const)("ignores Enter with %s", (modifier) => {
    const event = enter({ [modifier]: true });
    const onAdd = vi.fn();
    handleRowEnter(event, true, onAdd);
    expect(event.preventDefault).not.toHaveBeenCalled();
    expect(onAdd).not.toHaveBeenCalled();
  });
});

describe("changedRefs", () => {
  it("keeps the order of the links that stay and puts new ones last", () => {
    expect(changedRefs(["c", "a"], ["a", "b", "c"])).toEqual(["c", "a", "b"]);
    expect(changedRefs(["c", "a"], ["a"])).toEqual(["a"]);
    expect(changedRefs([], [])).toEqual([]);
  });
});

describe("ingredientNamesOf", () => {
  it("lists the id and name of every ingredient across the groups, in order", () => {
    const groups = [
      { name: "", ingredients: [ingredient("a", "Flour")] },
      { name: "Topping", ingredients: [{ ...ingredient("b", "Cress"), info: "fresh", food: "cress" }] },
    ];
    expect(ingredientNamesOf(groups)).toEqual([{ id: "a", name: "Flour" }, { id: "b", name: "Cress" }]);
  });
});

describe("sameIngredientNames", () => {
  const names = [{ id: "a", name: "Flour" }, { id: "b", name: "Milk" }];

  it("is true for the same ids and names, whatever else changed", () => {
    expect(sameIngredientNames(names, [{ id: "a", name: "Flour" }, { id: "b", name: "Milk" }])).toBe(true);
  });

  it("is false when a name, the order or the count differs", () => {
    expect(sameIngredientNames(names, [{ id: "a", name: "Flour" }, { id: "b", name: "Milks" }])).toBe(false);
    expect(sameIngredientNames(names, [names[1]!, names[0]!])).toBe(false);
    expect(sameIngredientNames(names, [names[0]!])).toBe(false);
  });
});

describe("ingredientLabel", () => {
  const all = [ingredient("a", "Flour"), ingredient("b", "")];

  it("uses the name of the ingredient", () => {
    expect(ingredientLabel(all, "a")).toBe("Flour");
  });

  it("falls back for unnamed or missing ingredients", () => {
    expect(ingredientLabel(all, "b")).toBe("Ingredient");
    expect(ingredientLabel(all, "gone")).toBe("Ingredient");
  });
});

describe("getDisabledMoves", () => {
  it("disables the moves past the ends", () => {
    expect(getDisabledMoves(0, 3)).toEqual(["up"]);
    expect(getDisabledMoves(1, 3)).toEqual([]);
    expect(getDisabledMoves(2, 3)).toEqual(["down"]);
    expect(getDisabledMoves(0, 1)).toEqual(["up", "down"]);
  });
});

describe("levelDifficulty", () => {
  it("stores a number that shows as the level it was picked for", () => {
    for (const [level, difficulty] of Object.entries(levelDifficulty)) expect(difficultyLevel(difficulty)).toBe(level);
  });
});

describe("nextRating", () => {
  it("sets the tapped star", () => {
    expect(nextRating(0, 3)).toBe(3);
    expect(nextRating(2, 5)).toBe(5);
  });

  it("clears the rating when the current star is tapped again", () => {
    expect(nextRating(3, 3)).toBe(0);
  });
});

describe("numeric inputs", () => {
  it("numberOrZero replaces NaN only", () => {
    expect(numberOrZero(NaN)).toBe(0);
    expect(numberOrZero(0)).toBe(0);
    expect(numberOrZero(2.5)).toBe(2.5);
  });

  it("minutesToSeconds converts and treats a cleared field as 0", () => {
    expect(minutesToSeconds(15)).toBe(900);
    expect(minutesToSeconds(NaN)).toBe(0);
    expect(minutesToSeconds(0.3)).toBe(18);
  });

  it("secondsToMinutes rounds to whole minutes", () => {
    expect(secondsToMinutes(900)).toBe(15);
    expect(secondsToMinutes(89)).toBe(1);
    expect(secondsToMinutes(0)).toBe(0);
  });
});

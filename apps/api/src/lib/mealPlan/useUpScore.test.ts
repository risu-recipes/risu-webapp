import type { PlannedFoods, SlotUseUp, UseUpFoods } from "./useUpScore";
import { describe, expect, it } from "bun:test";
import { compareUseUp, freshFoodsFor, plannedWindow, rankByUseUp, shareScore, slotUseUp, toBuyOf } from "./useUpScore";

const useUpScore = (foodIds: string[], slot: SlotUseUp) => ({ ...shareScore(foodIds, slot), toBuy: toBuyOf(foodIds, slot) });

const keeps: Record<string, number> = { "cream": 7, "parsley": 7, "spinach": 4, "leek": 14, "pasta": 730, "salt": 1825, "mushroom": 5, "onion": 30, "red-onion": 30, "chicken": 2 };
const parents: Record<string, string> = { "red-onion": "onion" };
const foods: UseUpFoods = { keepsDaysOf: (id) => keeps[id] ?? null, parentOf: (id) => parents[id] ?? null, staples: ["salt"] };
const planned = (date: string, recipeId: string, foodIds: string[]): PlannedFoods => ({ date, recipeId, foodIds });

describe("the window of a slot", () => {
  it("holds the recipes from today up to the day before the slot", () => {
    const entries = [{ date: "2026-12-22" }, { date: "2026-12-23" }, { date: "2026-12-24" }, { date: "2026-12-25" }];
    expect(plannedWindow(entries, "2026-12-23", "2026-12-25")).toEqual([{ date: "2026-12-23" }, { date: "2026-12-24" }]);
  });
});

describe("fresh foods", () => {
  it("counts a food while the days since are fewer than its keeping days minus one", () => {
    // spinach keeps 4 days: bought for the 23rd it counts on the 24th and 25th (1 and 2 days later), not on the 26th
    const window = [planned("2026-12-23", "r1", ["spinach"])];
    expect(freshFoodsFor(window, "2026-12-25", foods)).toEqual([{ foodId: "spinach", daysLeft: 1, dates: ["2026-12-23"] }]);
    expect(freshFoodsFor(window, "2026-12-26", foods)).toEqual([]);
  });

  it("leaves out long keepers, staples and foods of unknown keeping", () => {
    const window = [planned("2026-12-23", "r1", ["pasta", "salt", "unknown", "cream"])];
    expect(freshFoodsFor(window, "2026-12-24", foods).map((food) => food.foodId)).toEqual(["cream"]);
  });

  it("keeps the most urgent day of a food bought for several days", () => {
    const window = [planned("2026-12-23", "r1", ["cream"]), planned("2026-12-24", "r2", ["cream"])];
    expect(freshFoodsFor(window, "2026-12-25", foods)).toEqual([{ foodId: "cream", daysLeft: 4, dates: ["2026-12-23", "2026-12-24"] }]);
  });
});

describe("scoring a recipe", () => {
  const window = [planned("2026-12-24", "r1", ["cream", "parsley", "pasta", "chicken"]), planned("2026-12-23", "r2", ["spinach", "leek"])];
  const slot = () => slotUseUp(window, "2026-12-25", foods);

  it("counts each shared fresh food, more the sooner it must be used, and lists them most urgent first", () => {
    const score = useUpScore(["leek", "spinach", "potato"], slot());
    expect(score.shared).toEqual(["spinach", "leek"]);
    expect(score.days).toEqual(["2026-12-23"]);
    // spinach: 1 day left (1 + 1/1), leek: 11 days left (1 + 1/11)
    expect(score.score).toBeCloseTo(2 + 1 + 1 / 11);
  });

  it("counts what still has to be bought, without what the window or the staples cover", () => {
    expect(useUpScore(["cream", "pasta", "salt", "mushroom", "egg"], slot()).toBuy).toBe(2);
  });

  it("does not count a window food that is no longer fresh on the slot's day as bought", () => {
    // chicken keeps 2 days: bought for the 24th it is gone by the 25th, so a recipe with chicken still needs it
    expect(useUpScore(["cream", "chicken"], slot()).toBuy).toBe(1);
  });

  it("counts a staple's more specific kind as a fresh food to share and to buy", () => {
    const sweet: UseUpFoods = { ...foods, keepsDaysOf: (id) => (id === "palm-sugar" ? 10 : foods.keepsDaysOf(id)), parentOf: (id) => (id === "palm-sugar" ? "sugar" : foods.parentOf(id)), staples: ["sugar"] };
    const withPalmSugar = [planned("2026-12-24", "r1", ["palm-sugar"])];
    expect(freshFoodsFor(withPalmSugar, "2026-12-25", sweet).map((food) => food.foodId)).toEqual(["palm-sugar"]);
    expect(useUpScore(["palm-sugar", "mushroom"], slotUseUp([], "2026-12-25", sweet)).toBuy).toBe(2);
  });

  it("shares a food of the same family", () => {
    const withOnion = [planned("2026-12-24", "r1", ["onion"])];
    expect(useUpScore(["red-onion"], slotUseUp(withOnion, "2026-12-25", foods)).shared).toEqual(["onion"]);
  });
});

describe("counting each food once", () => {
  it("counts a food of the recipe once when the window bought two of its kinds", () => {
    // Onion and red onion were both bought; a recipe with onion uses one of them, not both
    const window = [planned("2026-12-24", "r1", ["onion", "red-onion"])];
    const keepsShort: UseUpFoods = { ...foods, keepsDaysOf: (id) => (id === "onion" || id === "red-onion" ? 7 : foods.keepsDaysOf(id)) };
    const score = useUpScore(["onion"], slotUseUp(window, "2026-12-25", keepsShort));
    expect(score.shared).toEqual(["onion"]);
    expect(score.score).toBeCloseTo(1 + 1 / 5);
  });

  it("counts a fresh food once when two foods of the recipe are of its family", () => {
    const window = [planned("2026-12-24", "r1", ["onion"])];
    const keepsShort: UseUpFoods = { ...foods, keepsDaysOf: (id) => (id === "onion" || id === "red-onion" ? 7 : foods.keepsDaysOf(id)) };
    expect(useUpScore(["onion", "red-onion"], slotUseUp(window, "2026-12-25", keepsShort)).shared).toEqual(["onion"]);
  });
});

describe("ties", () => {
  it("takes scores that are equal on paper as equal, so fewer foods to buy decides", () => {
    // Three foods with 1, 3 and 4 days left, or 1, 2 and 12: both 4 7/12, but the float sums differ in the last bit
    const sum = (daysLeft: number[]) => daysLeft.reduce((total, days) => total + 1 + 1 / days, 0);
    const a = sum([1, 3, 4]);
    const b = sum([1, 2, 12]);
    expect(a).not.toBe(b);
    expect(compareUseUp({ score: a, toBuy: 3 }, { score: b, toBuy: 0 })).toBeGreaterThan(0);
    expect(compareUseUp({ score: a, toBuy: 0 }, { score: b, toBuy: 0 })).toBe(0);
  });

  it("ranks the recipe with fewer foods to buy first among scores that tie", () => {
    const keepsDays: Record<string, number> = { a1: 3, a3: 5, a4: 6, b1: 3, b2: 4, b12: 14 };
    const tieFoods: UseUpFoods = { keepsDaysOf: (id) => keepsDays[id] ?? null, parentOf: () => null, staples: [] };
    const window = [planned("2026-12-24", "r1", ["a1", "a3", "a4", "b1", "b2", "b12"])];
    const ranked = rankByUseUp([{ id: "x", foodIds: ["a1", "a3", "a4", "x1", "x2", "x3"] }, { id: "y", foodIds: ["b1", "b2", "b12"] }], window, "2026-12-25", tieFoods);
    expect(ranked.map((entry) => [entry.candidate.id, entry.toBuy])).toEqual([["y", 0], ["x", 3]]);
  });
});

describe("ranking candidates", () => {
  const window = [planned("2026-12-24", "thu", ["cream", "parsley"]), planned("2026-12-23", "wed", ["leek", "cream"])];
  const candidate = (id: string, foodIds: string[]) => ({ id, foodIds });

  it("puts the best use first, breaks ties by fewer foods to buy, and leaves out recipes that share nothing", () => {
    const ranked = rankByUseUp(
      [candidate("soup", ["leek", "cream", "potato", "stock"]), candidate("pasta", ["cream", "parsley", "mushroom"]), candidate("salad", ["tomato"]), candidate("gratin", ["leek", "cream", "potato"])],
      window,
      "2026-12-25",
      foods
    );
    expect(ranked.map((entry) => entry.candidate.id)).toEqual(["pasta", "gratin", "soup"]);
    expect(ranked[0]).toMatchObject({ shared: ["cream", "parsley"], days: ["2026-12-23", "2026-12-24"], toBuy: 1 });
  });

  it("does not suggest a recipe already planned in the window", () => {
    expect(rankByUseUp([candidate("thu", ["cream"])], window, "2026-12-25", foods)).toEqual([]);
  });

  it("does not suggest a recipe already planned on the slot's own day", () => {
    expect(rankByUseUp([candidate("pasta", ["cream", "parsley"]), candidate("gratin", ["leek", "cream"])], window, "2026-12-25", foods, ["pasta"]).map((entry) => entry.candidate.id)).toEqual(["gratin"]);
  });

  it("suggests nothing when nothing fresh is left", () => {
    expect(rankByUseUp([candidate("pasta", ["pasta"])], [planned("2026-12-24", "r", ["pasta"])], "2026-12-25", foods)).toEqual([]);
  });
});

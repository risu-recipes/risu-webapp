import { describe, expect, it } from "vitest";
import { afterTap, changesOf, tickOf } from "./tickState";

const recipeIds = ["r1", "r2", "r3"];
const dinner = { id: "dinner", name: "Dinner", holders: ["r1", "r2", "r3"] };
const lunch = { id: "lunch", name: "Lunch", holders: ["r2"] };
const dessert = { id: "dessert", name: "Dessert", holders: [] };
const options = [dinner, lunch, dessert];

describe("the ticks of a sheet for several recipes", () => {
  it("starts with a tick when all have it, a dash when some do and nothing when none does", () => {
    expect(options.map((option) => tickOf(option, {}, 3))).toEqual(["all", "some", "none"]);
  });

  it("goes from a dash to all, to none and back to all", () => {
    expect([afterTap("some"), afterTap("all"), afterTap("none")]).toEqual(["all", "none", "all"]);
    expect(tickOf(lunch, { lunch: "none" }, 3)).toBe("none");
  });

  it("names only the recipes that change", () => {
    expect(changesOf(options, { dinner: "none", lunch: "all", dessert: "all" }, recipeIds)).toEqual({
      add: [{ id: "lunch", recipeIds: ["r1", "r3"] }, { id: "dessert", recipeIds }],
      remove: [{ id: "dinner", recipeIds }],
    });
  });

  it("has nothing to change when nothing was tapped or a tap was taken back", () => {
    expect(changesOf(options, {}, recipeIds)).toEqual({ add: [], remove: [] });
    expect(changesOf(options, { dinner: "all", dessert: "none" }, recipeIds)).toEqual({ add: [], remove: [] });
  });
});

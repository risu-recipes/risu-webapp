import { describe, expect, it } from "vitest";
import { makeFood } from "../../../test/foodFixtures";
import { offeredFoods } from "./offeredFoods";

const foods = [
  makeFood("tomato", "Tomato", "Tomatoes", { aisle: "produce" }),
  makeFood("spinach", "Spinach", "Spinach", { aisle: "produce" }),
  makeFood("egg", "Egg", "Eggs", { aisle: "dairy" }),
  makeFood("quail-egg", "Quail egg", "Quail eggs", { aisle: "dairy", parent: "egg" }),
  makeFood("rice", "Rice", "Rice", { aisle: "pantry" }),
];
const byId = new Map(foods.map((food) => [food.id, food]));
const shown = (suggested: string[], searched: string[] = []) => offeredFoods(byId, suggested, searched).map((group) => [group.id, group.foods.map((food) => food.id)]);

describe("the foods to tap", () => {
  it("come in their groups, in the order suggested, without empty groups and unknown foods", () => {
    expect(shown(["rice", "spinach", "egg", "gone", "tomato"])).toEqual([["vegetables", ["spinach", "tomato"]], ["protein", ["egg"]], ["cupboard", ["rice"]]]);
  });

  it("get the ones found through the search at the end of their group, each once", () => {
    expect(shown(["egg", "tomato"], ["quail-egg", "tomato", "rice"])).toEqual([["vegetables", ["tomato"]], ["protein", ["egg", "quail-egg"]], ["cupboard", ["rice"]]]);
  });
});

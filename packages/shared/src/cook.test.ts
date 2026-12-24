import type { FoodAisle } from "./foods/foodData";
import { describe, expect, it } from "vitest";
import { foodGroupOf, foodGroups, maxSimilarPicks, parseSimilarPicks, similarQuerySchema } from "./cook";
import { foodAisles } from "./foods/foodData";

const parents: Record<string, string> = { "egg-yolk": "egg", "smoked-tofu": "tofu", "red-onion": "onion" };
const parentOf = (id: string) => parents[id] ?? null;
const groupOf = (id: string, aisle: FoodAisle) => foodGroupOf({ id, aisle }, parentOf);

describe("the groups foods are offered in", () => {
  it("has a group for every aisle", () => {
    for (const aisle of foodAisles) expect(foodGroups).toContain(groupOf("anything", aisle));
    expect([groupOf("red-onion", "produce"), groupOf("bacon", "meat"), groupOf("salmon", "fish"), groupOf("feta", "dairy"), groupOf("rice", "pantry"), groupOf("bread", "bakery")])
      .toEqual(["vegetables", "protein", "protein", "dairy", "cupboard", "cupboard"]);
  });

  it("keeps eggs, tofu and pastry out of dairy, their kinds too", () => {
    expect([groupOf("egg", "dairy"), groupOf("egg-yolk", "dairy"), groupOf("smoked-tofu", "dairy"), groupOf("filo-pastry", "dairy")]).toEqual(["protein", "protein", "protein", "cupboard"]);
  });
});

describe("the picked recipes of a search for similar ones", () => {
  it("are read once each, in order, up to the limit", () => {
    expect(parseSimilarPicks("b, a,,b")).toEqual(["b", "a"]);
    expect(parseSimilarPicks(null)).toEqual([]);
    expect(parseSimilarPicks(Array.from({ length: 30 }, (_, index) => `r${index}`).join(","))).toHaveLength(maxSimilarPicks);
  });

  it("are needed; everyone's recipes are searched unless asked otherwise", () => {
    expect(similarQuerySchema.safeParse({}).success).toBe(false);
    expect(similarQuerySchema.parse({ recipes: "a" })).toEqual({ recipes: "a", scope: "everyone", limit: 50 });
    expect(similarQuerySchema.safeParse({ recipes: "a", limit: "51" }).success).toBe(false);
  });
});

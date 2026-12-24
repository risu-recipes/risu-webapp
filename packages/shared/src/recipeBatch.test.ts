import { describe, expect, it } from "vitest";
import { batchCollectionsSchema, batchLinksSchema, batchRecipesSchema, batchShoppingSchema, maxBatchRecipes, maxBatchShopping } from "./recipeBatch";

const ids = (count: number) => Array.from({ length: count }, (_, index) => `r${index}`);

describe("batch bodies", () => {
  it("takes every recipe once, up to the limit", () => {
    expect(batchRecipesSchema.safeParse({ recipeIds: ids(maxBatchRecipes) }).success).toBe(true);
    expect(batchRecipesSchema.safeParse({ recipeIds: ids(maxBatchRecipes + 1) }).success).toBe(false);
    expect(batchRecipesSchema.safeParse({ recipeIds: ["r1", "r1"] }).success).toBe(false);
    expect(batchRecipesSchema.safeParse({ recipeIds: [] }).success).toBe(false);
    expect(batchShoppingSchema.safeParse({ recipeIds: ids(maxBatchShopping + 1) }).success).toBe(false);
  });

  it("needs at least one change", () => {
    expect(batchLinksSchema.safeParse({}).success).toBe(false);
    expect(batchLinksSchema.parse({ add: [{ id: "a", recipeIds: ["r1"] }] })).toEqual({ add: [{ id: "a", recipeIds: ["r1"] }], remove: [] });
    expect(batchCollectionsSchema.safeParse({ create: [{ name: " Party ", recipeIds: ["r1"] }] }).data?.create[0].name).toBe("Party");
  });

  it("wants a position for every recipe or for none", () => {
    const add = (positions?: number[]) => batchCollectionsSchema.safeParse({ add: [{ id: "a", recipeIds: ["r1", "r2"], positions }] }).success;
    expect([add(), add([3, 0]), add([3])]).toEqual([true, true, false]);
  });
});

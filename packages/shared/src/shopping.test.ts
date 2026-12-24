import { addRecipeSchema, manualItemPatchSchema, manualItemSchema } from "./shopping";

describe("input schemas", () => {
  it("defaults the multiplier to 1 and rejects unusable ones", () => {
    expect(addRecipeSchema.parse({ recipeId: "r" }).amountMultiplier).toBe(1);
    expect(addRecipeSchema.safeParse({ recipeId: "r", amountMultiplier: 0 }).success).toBe(false);
    expect(addRecipeSchema.safeParse({ recipeId: "r", amountMultiplier: -2 }).success).toBe(false);
  });

  it("takes a manual item with just a name", () => {
    expect(manualItemSchema.parse({ name: " Milk " })).toEqual({ name: "Milk", amount: null, unit: "" });
    expect(manualItemSchema.safeParse({ name: " " }).success).toBe(false);
  });

  it("needs a field to change", () => {
    expect(manualItemPatchSchema.safeParse({}).success).toBe(false);
    expect(manualItemPatchSchema.parse({ amount: 2 })).toEqual({ amount: 2 });
  });
});

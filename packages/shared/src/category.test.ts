import { categoryInputSchema, categoryNameMaxLength, categoryPatchSchema } from "./category";

describe("categoryInputSchema", () => {
  it("trims the name and fills icon, tint and share of the day", () => {
    expect(categoryInputSchema.parse({ name: "  Soups " })).toEqual({ name: "Soups", icon: "pot", tint: null, mealShare: null });
  });

  it("takes a share of the day of 1 to 100 whole percent, or none", () => {
    for (const mealShare of [1, 35, 100, null]) {
      expect(categoryInputSchema.parse({ name: "A", mealShare }).mealShare).toBe(mealShare);
    }
    for (const mealShare of [0, 101, 12.5, -1, "25"]) {
      expect(categoryInputSchema.safeParse({ name: "A", mealShare }).success).toBe(false);
    }
  });

  it("requires a name of at most 40 characters", () => {
    expect(categoryInputSchema.safeParse({ name: "  " }).success).toBe(false);
    expect(categoryInputSchema.safeParse({ name: "a".repeat(categoryNameMaxLength) }).success).toBe(true);
    expect(categoryInputSchema.safeParse({ name: "a".repeat(categoryNameMaxLength + 1) }).success).toBe(false);
  });

  it("rejects an unknown icon or tint", () => {
    expect(categoryInputSchema.safeParse({ name: "A", icon: "rocket" }).success).toBe(false);
    expect(categoryInputSchema.safeParse({ name: "A", tint: "neon" }).success).toBe(false);
  });

  it("has no meal slot any more and drops one an old client sends", () => {
    expect(categoryInputSchema.parse({ name: "A", meal: "lunch" })).toEqual({ name: "A", icon: "pot", tint: null, mealShare: null });
  });
});

describe("categoryPatchSchema", () => {
  it("needs at least one field", () => {
    expect(categoryPatchSchema.safeParse({}).success).toBe(false);
    expect(categoryPatchSchema.parse({ tint: null })).toEqual({ tint: null });
    expect(categoryPatchSchema.safeParse({ meal: null }).success).toBe(false);
  });

  it("keeps a share of the day that is not sent, and clears it with null", () => {
    expect(categoryPatchSchema.parse({ name: "B" })).toEqual({ name: "B" });
    expect(categoryPatchSchema.parse({ mealShare: null })).toEqual({ mealShare: null });
    expect(categoryPatchSchema.parse({ mealShare: 25 })).toEqual({ mealShare: 25 });
    expect(categoryPatchSchema.safeParse({ mealShare: 0 }).success).toBe(false);
  });
});

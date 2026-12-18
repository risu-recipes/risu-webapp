import { categoryInputSchema, categoryNameMaxLength, categoryPatchSchema } from "./category";

describe("categoryInputSchema", () => {
  it("trims the name and fills icon and tint", () => {
    expect(categoryInputSchema.parse({ name: "  Soups " })).toEqual({ name: "Soups", icon: "pot", tint: null });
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
    expect(categoryInputSchema.parse({ name: "A", meal: "lunch" })).toEqual({ name: "A", icon: "pot", tint: null });
  });
});

describe("categoryPatchSchema", () => {
  it("needs at least one field", () => {
    expect(categoryPatchSchema.safeParse({}).success).toBe(false);
    expect(categoryPatchSchema.parse({ tint: null })).toEqual({ tint: null });
    expect(categoryPatchSchema.safeParse({ meal: null }).success).toBe(false);
  });
});

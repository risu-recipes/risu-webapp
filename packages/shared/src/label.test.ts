import { labelInputSchema, labelPatchSchema, recipeLabelsSchema } from "./label";

describe("labelInputSchema", () => {
  const valid = { text: "Favourite", color: "coral", icon: "heart" };

  it("accepts a label", () => {
    expect(labelInputSchema.parse(valid)).toEqual(valid);
  });

  it("requires text of at most 30 characters", () => {
    expect(labelInputSchema.safeParse({ ...valid, text: " " }).success).toBe(false);
    expect(labelInputSchema.safeParse({ ...valid, text: "a".repeat(31) }).success).toBe(false);
  });

  it("rejects an unknown colour or icon", () => {
    expect(labelInputSchema.safeParse({ ...valid, color: "#ff0000" }).success).toBe(false);
    expect(labelInputSchema.safeParse({ ...valid, icon: "pot" }).success).toBe(false);
  });
});

describe("labelPatchSchema", () => {
  it("needs at least one field", () => {
    expect(labelPatchSchema.safeParse({}).success).toBe(false);
    expect(labelPatchSchema.parse({ text: "Done" })).toEqual({ text: "Done" });
  });
});

describe("recipeLabelsSchema", () => {
  it("drops duplicates", () => {
    expect(recipeLabelsSchema.parse({ labelIds: ["a", "a", "b"] })).toEqual({ labelIds: ["a", "b"] });
  });
});

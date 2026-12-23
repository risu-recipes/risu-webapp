import type { Category } from "@risu/shared/category";
import { describe, expect, it } from "vitest";
import { withCategories } from "./recipeCategories";

const category = (id: string, name: string): Category => ({ id, name, icon: "pot", tint: null, mealShare: null });

describe("withCategories", () => {
  it("adds the categories the ids name, in the order of the ids", () => {
    const result = withCategories([category("a", "Starters"), category("b", "Mains")])({ categoryIds: ["b", "a"] });
    expect(result.categories.map((c) => c.name)).toEqual(["Mains", "Starters"]);
  });

  it("leaves out ids without a known category", () => {
    expect(withCategories([category("a", "Starters")])({ categoryIds: ["gone"] }).categories).toEqual([]);
  });

  it("keeps the other fields", () => {
    expect(withCategories([])({ categoryIds: [], title: "Soup" })).toMatchObject({ title: "Soup" });
  });
});

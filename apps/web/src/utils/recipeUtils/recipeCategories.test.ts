import type { Category } from "@risu/shared/category";
import { describe, expect, it } from "vitest";
import { withCategories } from "./recipeCategories";

const category = (id: string, name: string): Category => ({ id, name, icon: "pot", tint: null });

describe("withCategories", () => {
  it("adds the categories the ids name, in the order of the ids", () => {
    const result = withCategories({ categoryIds: ["b", "a"] }, [category("a", "Starters"), category("b", "Mains")]);
    expect(result.categories.map((c) => c.name)).toEqual(["Mains", "Starters"]);
  });

  it("leaves out ids without a known category", () => {
    expect(withCategories({ categoryIds: ["gone"] }, [category("a", "Starters")]).categories).toEqual([]);
  });

  it("keeps the other fields", () => {
    expect(withCategories({ categoryIds: [], title: "Soup" }, [])).toMatchObject({ title: "Soup" });
  });
});

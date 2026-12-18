import type { RecipeCategory } from "../../models/recipe";
import { describe, expect, it } from "vitest";
import { makeCategory } from "../../test/recipeFixtures";
import { matchCategories, recipeFileName, resolveCategoryIds } from "./exportImportUtils";

const categories: RecipeCategory[] = [
  makeCategory({ id: "c1", name: "Dinner" }),
  makeCategory({ id: "c2", name: "Dessert" }),
  makeCategory({ id: "c3", name: "Snack" }),
];

const makeRecipe = (patch: Partial<Parameters<typeof matchCategories>[0]> = {}) => ({
  categoryIds: [],
  categories: [],
  ...patch,
});

describe("matchCategories", () => {
  it("matches by id, by category id and by name", () => {
    const recipe = makeRecipe({
      categoryIds: ["c1"],
      categories: [
        { id: "x", name: "Dessert" },
        { id: "c3", name: "Other" },
        { id: "y", name: "Unknown" },
      ],
    });
    expect(matchCategories(recipe, categories).map((c) => c.id)).toEqual(["c1", "c2", "c3"]);
  });

  it("returns nothing for a recipe without categories", () => {
    expect(matchCategories(makeRecipe(), categories)).toEqual([]);
  });
});

describe("resolveCategoryIds", () => {
  it("keeps the known categories named by id or name", () => {
    const recipe = makeRecipe({
      categoryIds: ["c1", "gone"],
      categories: [{ id: "", name: "Dessert" }],
    });
    expect(resolveCategoryIds(recipe, categories)).toEqual(["c1", "c2"]);
  });

  it("keeps the ids when there is no category list to match against", () => {
    const recipe = makeRecipe({ categoryIds: ["gone"] });
    expect(resolveCategoryIds(recipe, [])).toEqual(["gone"]);
  });
});

describe("recipeFileName", () => {
  it("joins the words of the title with dashes", () => {
    expect(recipeFileName("Tomato soup")).toBe("Tomato-soup");
    expect(recipeFileName("  Käse / Spätzle!  ")).toBe("Käse-Spätzle");
  });

  it("falls back for a title without letters", () => {
    expect(recipeFileName("???")).toBe("recipe");
  });
});

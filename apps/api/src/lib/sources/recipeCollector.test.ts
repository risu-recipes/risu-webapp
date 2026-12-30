import type { FoundRecipe } from "./foundRecipe";
import { maxSourceRecipes } from "@risu/shared/sourceFormat";
import { describe, expect, it } from "bun:test";
import { foundRecipe, unknownDate } from "./foundRecipe";
import { createRecipeCollector } from "./recipeCollector";

const soup = foundRecipe({
  fields: { id: "soup", title: "Soup", language: "en", ownerName: "", categories: [], ingredientCategories: [], stepCategories: [], sources: [], createdAt: unknownDate },
  pictures: { cover: null, coverThumb: null, steps: {} },
  originalUrl: null,
})!;
const soupOf = (id: string, note = ""): FoundRecipe => ({ ...soup, entry: { ...soup.entry, id }, recipe: { ...soup.recipe, id, note } });

describe("createRecipeCollector", () => {
  it("keeps one recipe per id", () => {
    const found = createRecipeCollector();
    [soupOf("a"), undefined, soupOf("a"), soupOf("b")].forEach(found.add);
    expect(found.recipes().map(({ entry }) => entry.id)).toEqual(["a", "b"]);
  });

  it("is full at the most recipes a source may have", () => {
    const found = createRecipeCollector();
    for (let index = 0; index < maxSourceRecipes; index++) found.add(soupOf(`r${index}`));
    expect(found.isFull()).toBe(true);
    found.add(soupOf("more"));
    expect(found.recipes()).toHaveLength(maxSourceRecipes);
  });

  it("takes no more than 64 MB in all", () => {
    const found = createRecipeCollector();
    const note = "x".repeat(250 * 1024);
    for (let index = 0; index < 300; index++) found.add(soupOf(`r${index}`, note));
    const { length } = found.recipes();
    expect(length).toBeGreaterThan(250);
    expect(length).toBeLessThan(263);
  });
});

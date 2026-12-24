import { recipeJsonExamples } from "@risu/shared/testRecipeJson";
import { describe, expect, it } from "bun:test";
import { readImport } from "../../../../test/zips";

describe("Risu recipe JSON", () => {
  it.each(recipeJsonExamples)("reads like the editor: $name", async ({ json, read }) => {
    const { bundle } = await readImport("recipe.json", JSON.stringify(json));
    expect(bundle!.warnings).toEqual({});
    const [{ fields, rating, categories }] = bundle!.recipes;
    expect({ ...fields, rating, categories }).toEqual(read);
  });

  it("reads one recipe in the editor's format, as an AI writes it", async () => {
    const recipe = {
      title: "Pancakes",
      description: "Fluffy",
      language: "en",
      difficulty: 2,
      prepTime: 600,
      amountsTo: { amount: 4, unit: "pieces" },
      categories: [{ label: "Breakfast" }],
      ingredientCategories: [{ name: "", ingredients: [{ name: "Flour", amount: 200, unit: "g", description: "sifted" }, { name: "" }] }],
      stepCategories: [{ steps: [{ text: "Mix", timer: { seconds: 120 } }, { text: "  " }] }],
    };
    const { format, bundle } = await readImport("pancakes.json", JSON.stringify(recipe));
    expect(format).toBe("risu-recipes");
    const [read] = bundle!.recipes;
    expect(read.fields).toMatchObject({ title: "Pancakes", description: "Fluffy", language: "en", difficulty: 2, prepTime: 600, amountsTo: { amount: 4, unit: "pieces" } });
    expect(read.fields.ingredientCategories[0].ingredients).toMatchObject([{ name: "Flour", amount: 200, unit: "g", info: "sifted" }]);
    expect(read.fields.stepCategories[0].steps).toMatchObject([{ text: "Mix", timer: { seconds: 120 } }]);
    expect(read.categories).toEqual(["Breakfast"]);
  });

  it("reads a list, skips what is no recipe and warns about it", async () => {
    const { format, bundle } = await readImport("list.json", JSON.stringify([{ title: "A", stepCategories: [{ steps: [{ text: "Go" }] }] }, { hello: "world" }, { title: "", stepCategories: [] }]));
    expect(format).toBe("risu-recipes");
    expect(bundle!.recipes.map((recipe) => recipe.fields.title)).toEqual(["A"]);
    expect(bundle!.warnings).toEqual({ recipe_unreadable: 2 });
  });

  it("clips text that is too long instead of failing", async () => {
    const { bundle } = await readImport("long.json", JSON.stringify({ title: "x".repeat(500), stepCategories: [{ steps: [{ text: "y".repeat(10_000) }] }] }));
    expect(bundle!.recipes[0].fields.title).toHaveLength(200);
    expect(bundle!.recipes[0].fields.stepCategories[0].steps[0].text).toHaveLength(5000);
  });
});

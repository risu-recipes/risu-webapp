import { describe, expect, it } from "bun:test";
import { photoWithGps } from "../../../../test/images";
import { readImport, zipOf } from "../../../../test/zips";

// recipe.json as Tandoor's RecipeExportSerializer writes it (cookbook/serializer.py), trimmed to what matters
const pizza = {
  name: "Pizza",
  description: "Neapolitan",
  keywords: [{ name: "Dinner", description: "" }, { name: "Italian", description: "" }],
  steps: [
    {
      name: "Dough",
      instruction: "Mix and knead.",
      ingredients: [
        { food: { name: "Flour", plural_name: null }, unit: { name: "g" }, amount: "500.000", note: "type 00", order: 0, is_header: false, no_amount: false },
        { food: { name: "Salt" }, unit: null, amount: "0", note: "", order: 1, is_header: false, no_amount: true },
      ],
      time: 10,
      order: 0,
      show_as_header: true,
    },
    {
      name: "Topping",
      instruction: "Spread and bake.",
      ingredients: [
        { food: null, unit: null, amount: "0", note: "Sauce", order: 0, is_header: true, no_amount: false },
        { food: { name: "Tomatoes" }, unit: { name: "g" }, amount: 400, note: "", order: 1, is_header: false, no_amount: false },
      ],
      time: 0,
      order: 1,
      show_as_header: true,
    },
  ],
  working_time: 30,
  waiting_time: 120,
  internal: true,
  nutrition: null,
  servings: 2,
  servings_text: "pizzas",
  source_url: "https://example.com/pizza",
};

describe("Tandoor", () => {
  it("reads every recipe zip of the export with its picture", async () => {
    const zip = await zipOf({
      "12.zip": await zipOf({ "recipe.json": pizza, "image.jpg": await photoWithGps() }),
      "13.zip": await zipOf({ "recipe.json": { name: "Tea", steps: [{ instruction: "Steep", ingredients: [], order: 0 }] } }),
    });
    const { format, bundle, pictures } = await readImport("export_2026-12-21.zip", zip);
    expect(format).toBe("tandoor");
    const [recipe, tea] = bundle!.recipes;
    expect(recipe.fields).toMatchObject({
      title: "Pizza",
      description: "Neapolitan",
      prepTime: 1800,
      cookingTime: 7200,
      amountsTo: { amount: 2, unit: "pizzas" },
      sources: [{ name: "example.com", url: "https://example.com/pizza" }],
    });
    expect(recipe.fields.ingredientCategories.map((group) => [group.name, group.ingredients.map((ingredient) => [ingredient.amount, ingredient.unit, ingredient.name, ingredient.info ?? ""])])).toEqual([
      ["Dough", [[500, "g", "Flour", "type 00"], [0, "", "Salt", ""]]],
      ["Sauce", [[400, "g", "Tomatoes", ""]]],
    ]);
    const steps = recipe.fields.stepCategories.flatMap((group) => group.steps.map((step) => [group.name, step.text, (typeof step.timer === "object" ? step.timer.seconds : null), step.ingredientRefs.length]));
    expect(steps).toEqual([["Dough", "Mix and knead.", 600, 2], ["Topping", "Spread and bake.", null, 1]]);
    expect(recipe.tags).toEqual(["Dinner", "Italian"]);
    expect(pictures.get("Pizza/cover")!.byteLength).toBeGreaterThan(100);
    expect(tea.cover).toBeNull();
  });

  it("reads the picture of a recipe zip that has folder entries too", async () => {
    const photo = await photoWithGps();
    const inner = await zipOf({ "a/": "", "b/": "", "c/": "", "recipe.json": pizza, "image.jpg": photo });
    const { bundle, pictures } = await readImport("export.zip", await zipOf({ "12.zip": inner }));
    expect(bundle!.recipes.map((recipe) => recipe.fields.title)).toEqual(["Pizza"]);
    expect(pictures.get("Pizza/cover")).toEqual(photo);
  });

  it("warns about a recipe zip it cannot read and goes on", async () => {
    const zip = await zipOf({
      "1.zip": await zipOf({ "recipe.json": pizza }),
      "2.zip": "not a zip",
    });
    const { bundle } = await readImport("export.zip", zip);
    expect(bundle!.recipes.map((recipe) => recipe.fields.title)).toEqual(["Pizza"]);
    expect(bundle!.warnings).toEqual({ recipe_unreadable: 1 });
  });

  it("is not taken for a zip with other files next to the zips", async () => {
    const zip = await zipOf({ "1.zip": await zipOf({ "recipe.json": pizza }), "notes.txt": "hi" });
    expect((await readImport("mixed.zip", zip)).format).toBeUndefined();
  });
});

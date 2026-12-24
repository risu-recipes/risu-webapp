import { describe, expect, it } from "bun:test";
import { photoWithGps } from "../../../../test/images";
import { readImport, zipOf } from "../../../../test/zips";

// A recipe folder as Nextcloud Cookbook writes it (lib/Helper/Filter/JSON/*), downloaded from Nextcloud Files as a zip
const recipeJson = {
  "@context": "http://schema.org",
  "@type": "Recipe",
  "id": "1234",
  "name": "Flammkuchen",
  "description": "Thin and <b>crispy</b>",
  "url": "https://www.example.com/flammkuchen",
  "image": "https://www.example.com/flammkuchen.jpg",
  "prepTime": "PT0H20M0S",
  "cookTime": "PT0H15M0S",
  "totalTime": "PT0H35M0S",
  "recipeCategory": "Baking",
  "keywords": "dinner,quick",
  "recipeYield": 4,
  "tool": ["Oven"],
  "recipeIngredient": ["## Dough", "250 g flour", "150 ml water", "## Topping", "200 g crème fraîche", "1 onion"],
  "recipeInstructions": ["Knead the dough.", "Bake for 15 minutes."],
  "nutrition": [],
  "inLanguage": "de-DE",
  "dateCreated": "2021-05-23T17:10:25+0000",
};

describe("Nextcloud Cookbook", () => {
  it("reads every recipe folder of the zip, at any depth, with its picture", async () => {
    const zip = await zipOf({
      "Rezepte/Flammkuchen/recipe.json": recipeJson,
      "Rezepte/Flammkuchen/full.jpg": await photoWithGps(),
      "Rezepte/Flammkuchen/thumb.jpg": "thumb",
      "Rezepte/Soup/recipe.json": { name: "Soup", recipeIngredient: ["1 l water"], recipeInstructions: ["Boil"] },
      "__MACOSX/Rezepte/Soup/recipe.json": "junk",
    });
    const { format, bundle, pictures } = await readImport("download.zip", zip);
    expect(format).toBe("nextcloud");
    expect(bundle!.recipes).toHaveLength(2);
    const [flammkuchen, soup] = bundle!.recipes;
    expect(flammkuchen.fields).toMatchObject({
      title: "Flammkuchen",
      description: "Thin and crispy",
      language: "de",
      prepTime: 1200,
      cookingTime: 900,
      amountsTo: { amount: 4 },
      sources: [{ name: "example.com", url: "https://www.example.com/flammkuchen" }],
    });
    expect(flammkuchen.fields.ingredientCategories.map((group) => [group.name, group.ingredients.map((ingredient) => [ingredient.amount, ingredient.unit, ingredient.name])])).toEqual([
      ["Dough", [[250, "g", "flour"], [150, "ml", "water"]]],
      ["Topping", [[200, "g", "crème fraîche"], [1, "", "onion"]]],
    ]);
    expect(flammkuchen.fields.stepCategories[0].steps.map((step) => step.text)).toEqual(["Knead the dough.", "Bake for 15 minutes."]);
    expect(flammkuchen.categories).toEqual(["Baking"]);
    expect(flammkuchen.createdAt).toEqual(new Date("2021-05-23T17:10:25Z"));
    expect(pictures.get("Flammkuchen/cover")!.byteLength).toBeGreaterThan(100);
    expect(soup.cover).toBeNull();
    expect(soup.fields.language).toBeUndefined();
  });

  it("is not taken for a zip without recipe folders", async () => {
    expect((await readImport("other.zip", await zipOf({ "notes/readme.txt": "hi" }))).format).toBeUndefined();
  });
});

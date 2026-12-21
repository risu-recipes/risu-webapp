import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "bun:test";
import { readImport } from "../../../test/zips";

const fixture = (name: string) => readFileSync(join(import.meta.dir, "../../recipes/import/fixtures", name), "utf8");

describe("schema.org Recipe", () => {
  it("reads a saved web page with the mapping of the import from a link, and keeps its language", async () => {
    const { format, bundle } = await readImport("gulasch.html", fixture("plain.html"));
    expect(format).toBe("schema-org");
    const [recipe] = bundle!.recipes;
    expect(recipe.fields).toMatchObject({ title: "Gulasch", language: "de", prepTime: 1800, cookingTime: 7200, amountsTo: { amount: 6 } });
    expect(recipe.fields.ingredientCategories[0].ingredients[0]).toMatchObject({ amount: 500, unit: "g", name: "Rindfleisch" });
    expect(recipe.fields.stepCategories[0].steps.map((step) => step.text)).toEqual(["Fleisch anbraten.", "Zwiebeln dazugeben.", "Zwei Stunden schmoren."]);
    // Pictures of a web page are links to its site and are never fetched by the import
    expect(recipe.cover).toBeNull();
  });

  it("reads a .json file with a graph of several recipes and their categories", async () => {
    const graph = {
      "@context": "https://schema.org",
      "@graph": [
        { "@type": "WebPage", "name": "Blog" },
        { "@type": "Recipe", "name": "Pesto", "inLanguage": "it", "recipeCategory": ["Sauce"], "recipeIngredient": ["50 g basil"], "recipeInstructions": [{ "@type": "HowToStep", "text": "Blend." }], "url": "https://example.com/pesto" },
        { "@type": ["Recipe"], "name": "Gnocchi", "recipeIngredient": ["1 kg potatoes"], "recipeInstructions": "Boil." },
      ],
    };
    const { format, bundle } = await readImport("recipes.json", JSON.stringify(graph));
    expect(format).toBe("schema-org");
    expect(bundle!.recipes.map((recipe) => recipe.fields.title)).toEqual(["Pesto", "Gnocchi"]);
    expect(bundle!.recipes[0]).toMatchObject({ categories: ["Sauce"], fields: { language: "it", sources: [{ url: "https://example.com/pesto" }] } });
  });

  it("is not taken for a page without a recipe", async () => {
    expect((await readImport("page.html", fixture("no-recipe.html"))).format).toBeUndefined();
  });
});

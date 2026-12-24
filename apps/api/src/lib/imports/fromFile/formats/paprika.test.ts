import { Buffer } from "node:buffer";
import { gzipSync } from "node:zlib";
import { describe, expect, it } from "bun:test";
import { photoWithGps } from "../../../../test/images";
import { readImport, testLimits, zipOf } from "../../../../test/zips";

// A recipe as Paprika exports it (fields as in Mealie's sample tests/data/migrations/paprika.zip), gzipped JSON
async function curry(extra: Record<string, unknown> = {}) {
  return {
    uid: "8F3D-1",
    name: "Green curry\n",
    ingredients: "Paste:\n2 tbsp curry paste\n400 ml coconut milk\n\nVegetables:\n1 zucchini",
    directions: "1. Fry the paste.\n\n2. Add the coconut milk and simmer.",
    description: "",
    notes: "Spicy!",
    nutritional_info: "500 kcal",
    servings: "4 servings",
    prep_time: "15 min",
    cook_time: "1 hr 5 min",
    total_time: "",
    difficulty: "Medium",
    rating: 4,
    categories: ["Thai", "Dinner"],
    source: "Grandma",
    source_url: "https://example.com/curry",
    image_url: "https://example.com/curry.jpg",
    photo_data: Buffer.from(await photoWithGps()).toString("base64"),
    photos: [],
    created: "2012-09-05 13:03:36",
    hash: "abc",
    ...extra,
  };
}

const packed = (recipe: object) => new Uint8Array(gzipSync(JSON.stringify(recipe)));

describe("Paprika", () => {
  it("reads a .paprikarecipes zip", async () => {
    const zip = await zipOf({ "Green curry.paprikarecipe": packed(await curry()), "Tea.paprikarecipe": packed({ name: "Tea", ingredients: "1 bag", directions: "Steep" }) });
    const { format, bundle, pictures } = await readImport("My Recipes.paprikarecipes", zip);
    expect(format).toBe("paprika");
    const [recipe, tea] = bundle!.recipes;
    expect(recipe.fields).toMatchObject({
      title: "Green curry",
      note: "Spicy!",
      difficulty: 3,
      prepTime: 900,
      cookingTime: 3900,
      amountsTo: { amount: 4, unit: "servings" },
      sources: [{ name: "Grandma", url: "https://example.com/curry" }],
    });
    expect(recipe.fields.ingredientCategories.map((group) => [group.name, group.ingredients.map((ingredient) => ingredient.name)])).toEqual([["Paste", ["curry paste", "coconut milk"]], ["Vegetables", ["zucchini"]]]);
    expect(recipe.fields.stepCategories[0].steps.map((step) => step.text)).toEqual(["Fry the paste.", "Add the coconut milk and simmer."]);
    expect(recipe).toMatchObject({ categories: ["Thai", "Dinner"], rating: 4, createdAt: new Date("2012-09-05T13:03:36Z") });
    expect(pictures.get("Green curry/cover")!.byteLength).toBeGreaterThan(100);
    expect(tea.cover).toBeNull();
  });

  it("reads a single .paprikarecipe, preferring the photos list", async () => {
    const photo = Buffer.from(await photoWithGps()).toString("base64");
    const { format, bundle, pictures } = await readImport("Green curry.paprikarecipe", packed(await curry({ photo_data: "", photos: [{ filename: "a.jpg", data: photo }] })));
    expect(format).toBe("paprika");
    expect(bundle!.recipes).toHaveLength(1);
    expect(pictures.get("Green curry/cover")!.byteLength).toBeGreaterThan(100);
  });

  it("warns about an entry it cannot unpack and goes on", async () => {
    const zip = await zipOf({ "a.paprikarecipe": packed(await curry()), "b.paprikarecipe": "not gzip", "__MACOSX/._a.paprikarecipe": "junk" });
    const { bundle } = await readImport("x.paprikarecipes", zip);
    expect(bundle!.recipes).toHaveLength(1);
    expect(bundle!.warnings).toEqual({ recipe_unreadable: 1 });
  });

  it("does not unpack more than a document may be", async () => {
    const big = packed({ name: "Big", ingredients: "x".repeat(200_000), directions: "y" });
    const { bundle } = await readImport("big.paprikarecipes", await zipOf({ "big.paprikarecipe": big }), testLimits({ documentBytes: 100_000 }));
    expect(bundle!.recipes).toHaveLength(0);
    expect(bundle!.warnings).toEqual({ recipe_unreadable: 1 });
  });

  it("counts what its entries unpack to against the budget of the upload", async () => {
    const padded = (length: number) => packed({ name: "Big", ingredients: "", directions: "y", notes: " ".repeat(length) });
    const zipped = (length: number) => zipOf(Object.fromEntries(Array.from({ length: 5 }, (_, index) => [`${index}.paprikarecipe`, padded(length)])));
    const limits = () => testLimits({ documentBytes: 100_000, budget: { entries: 100, bytes: 300_000 } });
    expect((await readImport("x.paprikarecipes", await zipped(50_000), limits())).bundle!.recipes).toHaveLength(5);
    // Entries over the size of a document are not kept, but unpacking them counts as well
    for (const length of [90_000, 200_000]) {
      await expect(readImport("x.paprikarecipes", await zipped(length), limits())).rejects.toThrow("unpack to more");
    }
  });
});

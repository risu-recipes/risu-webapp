import { recipeJsonExamples } from "@risu/shared/testRecipeJson";
import { describe, expect, it } from "vitest";
import { getDefaultRecipe } from "@/models/recipe";
import { getExampleRecipeJson } from "@/utils/recipeUtils/exampleRecipe";
import { describeJsonError, formatSchemaError, parseRecipe, parseRecipeJson, recipeSchema } from "./recipeSchema";

const example = () => JSON.parse(getExampleRecipeJson());

describe("parseRecipeJson", () => {
  it("accepts the example recipe", () => {
    const result = parseRecipeJson(getExampleRecipeJson());
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.recipe.title).toBe("Example Recipe");
    expect(result.recipe.ingredientCategories).toHaveLength(2);
    expect(result.recipe.stepCategories[0].steps[0].ingredientRefs).toEqual([
      "ex-ing-1",
      "ex-ing-2",
    ]);
  });

  it("names the line of a syntax error", () => {
    const result = parseRecipeJson("{\n  \"title\": \"Soup\"\n  \"prepTime\": 15\n}");
    expect(result).toEqual({
      success: false,
      error: expect.stringMatching(/^Line 3: this is not valid JSON/),
    });
  });

  it("reports text that is not JSON at all", () => {
    expect(parseRecipeJson("soup")).toMatchObject({ success: false, error: expect.stringContaining("not valid JSON") });
  });

  it("falls back to a general message when the engine names no position", () => {
    expect(describeJsonError("{", new Error("broken"))).toBe("This is not valid JSON.");
  });
});

describe("parseRecipe", () => {
  it.each(recipeJsonExamples)("reads like the import from a file: $name", ({ json, read }) => {
    const result = parseRecipe(json);
    if (!result.success) throw new Error(result.error);
    const { visibility: _visibility, categoryIds: _categoryIds, categories, ...fields } = result.recipe;
    expect({ ...fields, categories: categories.map((category) => category.name) }).toEqual(read);
  });

  it("fills missing fields with defaults and leaves the language to the editor", () => {
    const result = parseRecipe({ title: "Soup", id: "abc" });
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.recipe).not.toHaveProperty("id");
    expect(result.recipe.language).toBeUndefined();
    expect(result.recipe.prepTime).toBe(0);
    expect(result.recipe.visibility).toBe("private");
    expect(result.recipe.ingredientCategories).toHaveLength(1);
  });

  it("leaves what an import makes at nothing unless it says, while a new recipe starts at four", () => {
    const silent = parseRecipe({ title: "Soup" });
    const named = parseRecipe({ title: "Soup", amountsTo: { amount: 6, unit: "cups" } });
    expect(silent.success && silent.recipe.amountsTo).toEqual({ amount: 0, unit: "" });
    expect(named.success && named.recipe.amountsTo).toEqual({ amount: 6, unit: "cups" });
    expect(getDefaultRecipe().amountsTo).toEqual({ amount: 4, unit: "" });
  });

  it("keeps a language the import names and drops an invalid one", () => {
    const named = parseRecipe({ title: "Soup", language: "de" });
    const invalid = parseRecipe({ title: "Soup", language: "not a language!" });
    expect(named.success && named.recipe.language).toBe("de");
    expect(invalid.success && invalid.recipe.language).toBeUndefined();
  });

  it("keeps a step's timer, and drops one the app would refuse", () => {
    const result = parseRecipe({
      title: "Soup",
      stepCategories: [{ steps: [
        { text: "Own", timer: { seconds: 600, maxSeconds: 900 } },
        { text: "Off", timer: "off" },
        { text: "Bad", timer: { seconds: 0 } },
        { text: "None", timer: null },
        { text: "Absent" },
      ] }],
    });
    expect(result.success).toBe(true);
    if (!result.success) return;
    const steps = result.recipe.stepCategories[0].steps;
    expect(steps.map((step) => step.timer)).toEqual([{ seconds: 600, maxSeconds: 900 }, "off", undefined, undefined, undefined]);
    expect(steps.slice(2).some((step) => "timer" in step)).toBe(false);
  });

  it("keeps an ingredient's food, and drops one the app would refuse", () => {
    const result = parseRecipe({
      title: "Soup",
      ingredientCategories: [{ ingredients: [
        { name: "Red onion", food: "red-onion" },
        { name: "Love", food: "none" },
        { name: "Bad", food: "Not An Id" },
        { name: "Null", food: null },
        { name: "Absent" },
      ] }],
    });
    expect(result.success).toBe(true);
    if (!result.success) return;
    const ingredients = result.recipe.ingredientCategories[0].ingredients;
    expect(ingredients.map((ingredient) => ingredient.food)).toEqual(["red-onion", "none", undefined, undefined, undefined]);
    expect(ingredients.slice(2).some((ingredient) => "food" in ingredient)).toBe(false);
  });

  it("makes whole numbers of times and difficulty and clamps them", () => {
    const result = parseRecipe({ title: "Soup", prepTime: 90.6, cookingTime: -5, difficulty: 9 });
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.recipe.prepTime).toBe(91);
    expect(result.recipe.cookingTime).toBe(0);
    expect(result.recipe.difficulty).toBe(5);
  });

  it("reads a rating of 0 or null as not rated", () => {
    const zero = parseRecipe({ title: "Soup", rating: 0 });
    const none = parseRecipe({ title: "Soup", rating: null });
    const four = parseRecipe({ title: "Soup", rating: 4 });
    expect(zero.success && zero.recipe.rating).toBeNull();
    expect(none.success && none.recipe.rating).toBeNull();
    expect(four.success && four.recipe.rating).toBe(4);
  });

  it("takes categories by id or name, and an older export's label as the name", () => {
    const result = parseRecipe({
      title: "Soup",
      categories: [{ id: "c1" }, { name: "Dinner" }, { id: "c3", label: "Dessert" }],
    });
    expect(result.success && result.recipe.categories).toEqual([
      { id: "c1", name: "" },
      { id: "", name: "Dinner" },
      { id: "c3", name: "Dessert" },
    ]);
  });

  it("generates an id for steps without one", () => {
    const result = parseRecipe({
      title: "Soup",
      stepCategories: [{ steps: [{ text: "Stir" }, { id: "keep", text: "Serve" }] }],
    });
    expect(result.success).toBe(true);
    if (!result.success) return;
    const [stir, serve] = result.recipe.stepCategories[0].steps;
    expect(stir.id).not.toBe("");
    expect(serve.id).toBe("keep");
  });

  it("leaves rights alone: visibility and status in the input are dropped", () => {
    const result = parseRecipe({ title: "Soup", visibility: "public", status: "new", isPublic: true });
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.recipe.visibility).toBe("private");
    expect(result.recipe).not.toHaveProperty("status");
    expect(result.recipe).not.toHaveProperty("isPublic");
  });

  it("keeps sources from the input", () => {
    const result = parseRecipe({
      title: "Soup",
      sources: [{ name: "Site", url: "https://example.com" }, { url: "x" }],
    });
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.recipe.sources).toEqual([
      { name: "Site", url: "https://example.com" },
      { name: "", url: "x" },
    ]);
  });

  it("defaults sources to none", () => {
    const result = parseRecipe({ title: "Soup" });
    expect(result.success && result.recipe.sources).toEqual([]);
  });

  it("generates an id for ingredients without one", () => {
    const result = parseRecipe({
      title: "Soup",
      ingredientCategories: [{ ingredients: [{ name: "Water" }] }],
    });
    expect(result.success).toBe(true);
    if (!result.success) return;
    const ingredient = result.recipe.ingredientCategories[0].ingredients[0];
    expect(ingredient.id).not.toBe("");
    expect(ingredient.amount).toBe(0);
  });

  it("strips unknown fields", () => {
    const result = parseRecipe({ title: "Soup", admin: true });
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.recipe).not.toHaveProperty("admin");
  });

  it.each([
    ["a non-object", "soup", "expected object"],
    ["a missing title", { description: "x" }, "title"],
    ["an empty title", { title: "  " }, "Title is required"],
    [
      "ingredient groups that are not an array",
      { title: "x", ingredientCategories: "a" },
      "ingredientCategories",
    ],
    [
      "a group without ingredients",
      { title: "x", ingredientCategories: [{ name: "a" }] },
      "ingredientCategories › 0 › ingredients",
    ],
    [
      "a text amount",
      exampleWith((r) => (r.ingredientCategories[1].ingredients[0].amount = "5")),
      "ingredientCategories › 1 › ingredients › 0 › amount",
    ],
    [
      "a step without text",
      exampleWith((r) => delete r.stepCategories[0].steps[1].text),
      "Step 2 has no text",
    ],
    ["categories that are not an array", { title: "x", categories: 3 }, "categories"],
  ])("rejects %s", (_name, value, expected) => {
    const result = parseRecipe(value);
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error).toContain(expected);
  });
});

function exampleWith(change: (recipe: any) => void) {
  const recipe = example();
  change(recipe);
  return recipe;
}

describe("formatSchemaError", () => {
  const errorOf = (value: unknown) => {
    const result = recipeSchema.safeParse(value);
    if (result.success) throw new Error("expected a schema error");
    return result.error;
  };

  it("names the path and message of a nested problem", () => {
    const error = errorOf({
      title: "Soup",
      ingredientCategories: [
        { ingredients: [] },
        { ingredients: [{ name: "Salt", amount: "a pinch" }] },
      ],
    });
    expect(formatSchemaError(error)).toMatch(/^ingredientCategories › 1 › ingredients › 0 › amount: /);
  });

  it("says a missing step text or ingredient name in words, counting over all groups", () => {
    const steps = { title: "Soup", stepCategories: [{ steps: [{ text: "Boil" }] }, { steps: [{ text: "Stir" }, { ingredientRefs: [] }] }] };
    expect(parseRecipe(steps)).toEqual({ success: false, error: "Step 3 has no text" });
    const ingredients = { title: "Soup", ingredientCategories: [{ ingredients: [{ name: "Salt" }, { name: "Oil" }] }, { ingredients: [{ amount: 1 }] }] };
    expect(parseRecipe(ingredients)).toEqual({ success: false, error: "Ingredient 3 has no name" });
    expect(formatSchemaError(errorOf(steps))).toBe("Step 2 has no text");
  });

  it("leaves other problems with their path", () => {
    expect(parseRecipe({ title: "Soup", stepCategories: [{ steps: [{ text: 5 }] }] })).toMatchObject({ success: false, error: expect.stringMatching(/^stepCategories › 0 › steps › 0 › text: /) });
  });

  it("shows the message alone for a problem at the root", () => {
    expect(formatSchemaError(errorOf("soup"))).not.toContain("›");
  });

  it("counts the remaining problems", () => {
    const error = errorOf({ title: "", rating: "x", note: 1 });
    expect(error.issues).toHaveLength(3);
    expect(formatSchemaError(error)).toMatch(/\(and 2 more\)$/);
  });

  it("has no suffix for a single problem", () => {
    expect(formatSchemaError(errorOf({ title: " " }))).toBe("title: Title is required");
  });
});

describe("ingredient descriptions", () => {
  const ingredientsOf = (ingredients: object[]) => {
    const result = parseRecipe({ title: "Soup", ingredientCategories: [{ name: "Main", ingredients }] });
    if (!result.success) throw new Error(result.error);
    return result.recipe.ingredientCategories[0].ingredients;
  };

  it("keeps info, trimmed", () => {
    expect(ingredientsOf([{ name: "Onion", info: " finely chopped " }])[0].info).toBe("finely chopped");
  });

  it("accepts description as another name for info", () => {
    const [onion] = ingredientsOf([{ name: "Onion", description: "finely chopped" }]);
    expect(onion.info).toBe("finely chopped");
    expect(onion).not.toHaveProperty("description");
  });

  it("prefers info when both are given", () => {
    expect(ingredientsOf([{ name: "Onion", info: "diced", description: "chopped" }])[0].info).toBe("diced");
  });

  it("uses the description when info is empty", () => {
    expect(ingredientsOf([{ name: "Onion", info: " ", description: "chopped" }])[0].info).toBe("chopped");
  });

  it("accepts null for none", () => {
    const [onion] = ingredientsOf([{ name: "Onion", info: null, description: null }]);
    expect(onion).not.toHaveProperty("info");
    expect(onion).not.toHaveProperty("description");
  });

  it("leaves the field out when empty", () => {
    expect(ingredientsOf([{ name: "Onion", info: "  " }])[0]).not.toHaveProperty("info");
    expect(ingredientsOf([{ name: "Onion" }])[0]).not.toHaveProperty("info");
  });

  it("reads the description in the example the AI instructions show", () => {
    const result = parseRecipeJson(getExampleRecipeJson());
    if (!result.success) throw new Error(result.error);
    const water = result.recipe.ingredientCategories[0].ingredients[1];
    expect(water.info).toBe("lukewarm");
  });
});

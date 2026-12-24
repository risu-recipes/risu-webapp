import { describe, expect, it } from "bun:test";
import { photoWithGps } from "../../../../test/images";
import { readImport, zipOf } from "../../../../test/zips";
import { emptyBundle } from "../bundle";
import { addMealieRecipe } from "./mealieRecipe";

// The recipe JSON of Mealie's exports (mealie/schema/recipe/recipe.py), v3 with seconds and a v2 one without
const v3Recipe = {
  id: "5c6f0b4e-8f7a-4bd6-9d6b-0b3a4c1e2f10",
  user_id: "u1",
  group_id: "g1",
  name: "Lasagne",
  slug: "lasagne",
  description: "Layers",
  recipe_servings: 6,
  recipe_yield_quantity: 0,
  recipe_yield: "",
  total_time: "1 hour 30 minutes",
  prep_time: "30 minutes",
  perform_time: "1 hour",
  total_time_seconds: 5400,
  prep_time_seconds: 1800,
  perform_time_seconds: 3600,
  recipe_category: [{ id: "c1", name: "Pasta", slug: "pasta" }],
  tags: [{ id: "t1", name: "Oven", slug: "oven" }],
  rating: 4.5,
  org_url: "https://example.com/lasagne",
  date_added: "2024-03-01",
  created_at: "2024-03-01T10:00:00",
  last_made: "2024-05-02T19:00:00",
  recipe_ingredient: [
    { quantity: 500, unit: { name: "gram", abbreviation: "g", use_abbreviation: true }, food: { name: "minced meat" }, note: "beef", title: "Sauce", reference_id: "a1" },
    { quantity: 1, unit: null, food: null, note: "2 cans of tomatoes", title: "", reference_id: "a2", display: "2 cans of tomatoes" },
    { quantity: 12, unit: null, food: { name: "lasagne sheets" }, note: "", title: "Layers", reference_id: "a3" },
  ],
  recipe_instructions: [
    { id: "i1", title: "", summary: "", text: "Brown the meat.", ingredient_references: [{ reference_id: "a1" }], duration_seconds: 600 },
    { id: "i2", title: "Baking", summary: "Bake", text: "Layer and bake.", ingredient_references: [{ reference_id: "a3" }] },
  ],
  notes: [{ title: "Tip", text: "Rest it 10 minutes." }],
  nutrition: { calories: "800" },
  settings: { disable_amount: false },
};

const v2Recipe = {
  name: "Toast",
  slug: "toast",
  groupId: "g1",
  recipeYield: "2 slices",
  totalTime: "5 Minuten",
  recipeIngredient: [{ quantity: 1, unit: null, food: null, note: "2 slices of bread", disableAmount: true, referenceId: "r1" }],
  recipeInstructions: [{ text: "Toast them." }],
  orgURL: "https://example.com/toast",
  settings: { disableAmount: true },
};

describe("Mealie", () => {
  it("reads the zip of one recipe", async () => {
    const zip = await zipOf({ "lasagne.json": v3Recipe, "original.webp": await photoWithGps() });
    const { format, bundle, pictures } = await readImport("lasagne.zip", zip);
    expect(format).toBe("mealie");
    const [recipe] = bundle!.recipes;
    expect(recipe.fields).toMatchObject({
      title: "Lasagne",
      description: "Layers",
      prepTime: 1800,
      cookingTime: 3600,
      amountsTo: { amount: 6 },
      sources: [{ url: "https://example.com/lasagne" }],
    });
    expect(recipe.fields.ingredientCategories.map((group) => [group.name, group.ingredients.map((ingredient) => [ingredient.amount, ingredient.unit, ingredient.name])])).toEqual([
      ["Sauce", [[500, "g", "minced meat"], [2, "can", "tomatoes"]]],
      ["Layers", [[12, "", "lasagne sheets"]]],
    ]);
    const steps = recipe.fields.stepCategories.flatMap((group) => group.steps.map((step) => [group.name, step.text, (typeof step.timer === "object" ? step.timer.seconds : null), step.ingredientRefs.length]));
    expect(steps[0]).toEqual(["", "Brown the meat.", 600, 1]);
    expect(steps[1]![0]).toBe("Baking");
    expect(steps[1]![1]).toContain("Layer and bake.");
    expect(recipe.fields.note).toContain("Rest it 10 minutes.");
    expect(recipe).toMatchObject({ categories: ["Pasta"], tags: ["Oven"], rating: 5 });
    expect(bundle!.cooked).toHaveLength(1);
    expect(pictures.get("Lasagne/cover")!.byteLength).toBeGreaterThan(100);
  });

  it("reads the bulk export, in camelCase too, with free-text times and disabled amounts", async () => {
    const zip = await zipOf({
      "recipes/lasagne/lasagne.json": v3Recipe,
      "recipes/lasagne/images/original.webp": await photoWithGps(),
      "recipes/toast/toast.json": v2Recipe,
    });
    const { format, bundle, pictures } = await readImport("recipes.zip", zip);
    expect(format).toBe("mealie");
    expect(bundle!.recipes.map((recipe) => recipe.fields.title)).toEqual(["Lasagne", "Toast"]);
    const toast = bundle!.recipes[1];
    expect(toast.fields).toMatchObject({ amountsTo: { amount: 2, unit: "slices" }, sources: [{ url: "https://example.com/toast" }] });
    expect(toast.fields.ingredientCategories[0].ingredients[0]).toMatchObject({ amount: 2, name: "bread" });
    expect(toast.cover).toBeNull();
    expect(pictures.get("Lasagne/cover")!.byteLength).toBeGreaterThan(100);
  });

  it("reads an admin backup without looking at its users", async () => {
    const recipeId = "5c6f0b4e8f7a4bd69d6b0b3a4c1e2f10";
    const database = {
      alembic_version: [{ version_num: "x" }],
      users: [{ id: "u1", email: "admin@example.com", password: "$2b$12$secret" }],
      recipes: [{ id: recipeId, name: "Lasagne", slug: "lasagne", description: "Layers", recipe_servings: 4, prep_time: "20 minutes", perform_time: "1 hour", rating: 3, org_url: null, created_at: "2024-03-01T10:00:00" }],
      recipes_ingredients: [
        { id: 2, recipe_id: recipeId, position: 1, title: "", note: "", unit_id: "un1", food_id: "f2", quantity: 12, reference_id: "a3" },
        { id: 1, recipe_id: recipeId, position: 0, title: "Sauce", note: "beef", unit_id: "un2", food_id: "f1", quantity: 500, reference_id: "a1" },
      ],
      ingredient_units: [{ id: "un1", name: "sheet", abbreviation: "", use_abbreviation: false }, { id: "un2", name: "gram", abbreviation: "g", use_abbreviation: true }],
      ingredient_foods: [{ id: "f1", name: "minced meat" }, { id: "f2", name: "lasagne sheets" }],
      recipe_instructions: [{ id: "i1", recipe_id: recipeId, position: 0, title: "", text: "Brown the meat.", summary: "" }],
      recipe_ingredient_ref_link: [{ instruction_id: "i1", reference_id: "a1" }],
      categories: [{ id: "c1", name: "Pasta" }],
      recipes_to_categories: [{ recipe_id: recipeId, category_id: "c1" }],
      tags: [],
      recipes_to_tags: [],
      notes: [],
      households_to_recipes: [{ household_id: "h1", recipe_id: recipeId, last_made: "2024-05-02T19:00:00" }],
    };
    const zip = await zipOf({ "database.json": database, "data/recipes/5c6f0b4e-8f7a-4bd6-9d6b-0b3a4c1e2f10/images/original.webp": await photoWithGps() });
    const { format, bundle, pictures } = await readImport("mealie_2024.12.01.zip", zip);
    expect(format).toBe("mealie");
    const [recipe] = bundle!.recipes;
    expect(recipe.fields).toMatchObject({ title: "Lasagne", prepTime: 1200, cookingTime: 3600, amountsTo: { amount: 4 } });
    expect(recipe.fields.ingredientCategories.map((group) => [group.name, group.ingredients.map((ingredient) => [ingredient.amount, ingredient.unit, ingredient.name])])).toEqual([
      ["Sauce", [[500, "g", "minced meat"], [12, "sheet", "lasagne sheets"]]],
    ]);
    expect(recipe.fields.stepCategories[0].steps[0].ingredientRefs).toHaveLength(1);
    expect(recipe).toMatchObject({ categories: ["Pasta"], rating: 3 });
    expect(bundle!.cooked).toHaveLength(1);
    expect(pictures.get("Lasagne/cover")!.byteLength).toBeGreaterThan(100);
    expect(JSON.stringify(bundle)).not.toContain("admin@example.com");
  });

  it("puts the last cooking on the key the recipe got, and none for a recipe that could not be read", () => {
    const bundle = emptyBundle();
    addMealieRecipe(bundle, { ...v3Recipe, last_made: "2024-05-01T19:00:00" }, { key: "same", cover: null });
    addMealieRecipe(bundle, { ...v3Recipe, name: "Lasagne again" }, { key: "same", cover: null });
    addMealieRecipe(bundle, { ...v3Recipe, name: "" }, { key: "same-2", cover: null });
    expect(bundle.recipes.map((recipe) => recipe.key)).toEqual(["same", "same-2"]);
    expect(bundle.cooked).toEqual([
      { recipeKey: "same", cookedAt: new Date("2024-05-01T19:00:00") },
      { recipeKey: "same-2", cookedAt: new Date("2024-05-02T19:00:00") },
    ]);
    expect(bundle.warnings).toEqual({ recipe_unreadable: 1 });
  });
});

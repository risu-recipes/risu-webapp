import type { RecipeCategory, RecipeDraft } from "@/models/recipe";
import { describe, expect, it } from "vitest";
import { getDefaultRecipe } from "@/models/recipe";
import { makeCategory } from "@/test/recipeFixtures";
import { applyRecipeJson, recipeToJson, withoutCodeFence } from "./recipeJson";

const current = (patch: Partial<RecipeDraft> = {}): RecipeDraft => ({
  ...getDefaultRecipe(),
  language: "de",
  title: "Soup",
  visibility: "public",
  categoryIds: ["c1"],
  ...patch,
});

const categories: RecipeCategory[] = [
  makeCategory({ id: "c1", name: "Soups" }),
  makeCategory({ id: "c2", name: "Dinner" }),
];

const apply = (recipe: RecipeDraft, json: object, all = categories) => {
  const result = applyRecipeJson(recipe, JSON.stringify(json), all);
  if (!result.success) throw new Error(result.error);
  return result.recipe;
};

describe("withoutCodeFence", () => {
  it("takes the JSON out of the code block of an answer", () => {
    expect(withoutCodeFence("Here it is:\n```json\n{ \"title\": \"Soup\" }\n```\nEnjoy!")).toBe("{ \"title\": \"Soup\" }");
    expect(withoutCodeFence("```\n{}\n```")).toBe("{}");
  });

  it("leaves plain JSON alone, also with backticks in a text of it", () => {
    expect(withoutCodeFence(" {\"note\":\"```hot```\"}\n")).toBe("{\"note\":\"```hot```\"}");
  });
});

describe("recipeToJson", () => {
  it("shows the content and leaves out language, rights and categories by name", () => {
    const json = JSON.parse(recipeToJson(current({ note: "Hot" })));
    expect(json).toMatchObject({ title: "Soup", note: "Hot", categoryIds: ["c1"] });
    for (const key of ["id", "language", "visibility", "categories"]) {
      expect(json).not.toHaveProperty(key);
    }
  });

  it("comes back unchanged when applied as it is", () => {
    const recipe = current({
      ingredientCategories: [{ name: "", ingredients: [{ id: "i1", name: "Salt", amount: 1, unit: "g", info: "fine" }] }],
      stepCategories: [{ name: "", steps: [
        { id: "s1", text: "Add salt", ingredientRefs: ["i1"] },
        { id: "s2", text: "Simmer", ingredientRefs: [], timer: { seconds: 600, maxSeconds: 900 } },
        { id: "s3", text: "Rest 1 hour", ingredientRefs: [], timer: "off" },
      ] }],
      sources: [{ name: "Book", url: "" }],
    });
    expect(apply(recipe, JSON.parse(recipeToJson(recipe)))).toEqual(recipe);
  });
});

describe("applyRecipeJson", () => {
  it("takes the edited content and the language it names, but keeps the visibility", () => {
    const result = apply(current(), {
      title: "Stew",
      language: "en",
      visibility: "private",
    });
    expect(result).toMatchObject({ title: "Stew", language: "en", visibility: "public" });
  });

  it("keeps the language when the JSON names none or an invalid one", () => {
    expect(apply(current(), { title: "Stew" }).language).toBe("de");
    expect(apply(current(), { title: "Stew", language: "German!" }).language).toBe("de");
  });

  it("empties fields left out of the JSON", () => {
    const result = apply(current({ note: "Hot", rating: 4 }), { title: "Soup" });
    expect(result.note).toBe("");
    expect(result.rating).toBeNull();
  });

  it("matches categories by id or name and drops unknown ones", () => {
    const result = apply(current(), {
      title: "Soup",
      categoryIds: ["c1", "gone"],
      categories: [{ id: "x", name: "Dinner" }],
    });
    expect(result.categoryIds).toEqual(["c1", "c2"]);
  });

  it("keeps the category ids as they are while the categories are not loaded", () => {
    const result = apply(current(), { title: "Soup", categoryIds: ["gone"] }, []);
    expect(result.categoryIds).toEqual(["gone"]);
  });

  it("cleans sources and resolves position refs to ingredient ids", () => {
    const result = apply(current(), {
      title: "Soup",
      sources: [{ name: " Book ", url: "" }, { name: "", url: "" }],
      ingredientCategories: [{ ingredients: [{ id: "a", name: "Salt" }, { name: "Water" }] }],
      stepCategories: [{ steps: [{ id: "m", text: "Mix", ingredientRefs: ["$.0", "$.1", "nope"] }] }],
    });
    expect(result.sources).toEqual([{ name: "Book", url: "" }]);
    const water = result.ingredientCategories[0].ingredients[1];
    expect(water.id).toBeTruthy();
    expect(result.stepCategories[0].steps[0].ingredientRefs).toEqual(["a", water.id]);
  });

  it("gives copied ingredients a new id and keeps step links on the first", () => {
    const salt = { id: "i1", name: "Salt" };
    const result = apply(current(), {
      title: "Soup",
      ingredientCategories: [
        { ingredients: [salt, { ...salt, name: "Pepper" }] },
        { ingredients: [{ ...salt, name: "Sugar" }] },
      ],
      stepCategories: [{ steps: [{ id: "se", text: "Season", ingredientRefs: ["i1"] }] }],
    });
    const ids = result.ingredientCategories.flatMap((c) => c.ingredients.map((i) => i.id));
    expect(ids[0]).toBe("i1");
    expect(new Set(ids).size).toBe(3);
    expect(result.stepCategories[0].steps[0].ingredientRefs).toEqual(["i1"]);
  });

  it("reports invalid JSON and schema problems", () => {
    expect(applyRecipeJson(current(), "{ title", categories)).toEqual({
      success: false,
      error: expect.stringMatching(/^Line 1: this is not valid JSON/),
    });
    const result = applyRecipeJson(current(), JSON.stringify({ title: "" }), categories);
    expect(result.success).toBe(false);
  });
});

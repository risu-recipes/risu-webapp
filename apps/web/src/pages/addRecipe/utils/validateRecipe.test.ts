import { describe, expect, it } from "vitest";
import { getDefaultRecipe } from "../../../models/recipe";
import { titleProblem, validateRecipe } from "./validateRecipe";

const valid = { ...getDefaultRecipe(), title: "Soup" };

describe("validateRecipe", () => {
  it("accepts a recipe the API takes", () => {
    expect(validateRecipe(valid)).toEqual([]);
  });

  it("asks for a title, also when it is only spaces", () => {
    expect(validateRecipe({ ...valid, title: "" })).toEqual([{ path: "title", field: "title", key: "titleRequired" }]);
    expect(validateRecipe({ ...valid, title: "   " })[0].key).toBe("titleRequired");
  });

  it("names the field and the limit of a text that is too long", () => {
    const problems = validateRecipe({ ...valid, description: "x".repeat(5001) });
    expect(problems).toEqual([{ path: "description", field: "description", key: "tooLong", max: 5000 }]);
  });

  it("says where a long ingredient name is", () => {
    const recipe = {
      ...valid,
      ingredientCategories: [{ name: "", ingredients: [{ id: "i", name: "x".repeat(201), amount: 1, unit: "" }] }],
    };
    expect(validateRecipe(recipe)[0]).toMatchObject({ path: "ingredientCategories.0.ingredients.0.name", field: "ingredientCategories", key: "tooLong", max: 200 });
  });

  it("counts too many entries", () => {
    const sources = Array.from({ length: 21 }, () => ({ name: "a", url: "" }));
    expect(validateRecipe({ ...valid, sources })[0]).toMatchObject({ field: "sources", key: "tooMany", max: 20 });
  });

  it("names an ingredient without a name by its place in the whole list", () => {
    const recipe = {
      ...valid,
      ingredientCategories: [
        { name: "", ingredients: [{ id: "a", name: "Salt", amount: 1, unit: "" }] },
        { name: "Sauce", ingredients: [{ id: "b", name: "Oil", amount: 1, unit: "" }, { id: "c", name: " ", amount: 2, unit: "tbsp" }] },
      ],
    };
    expect(validateRecipe(recipe)).toEqual([
      { path: "ingredientCategories.1.ingredients.1.name", field: "ingredientCategories", key: "ingredientNameRequired", position: 3 },
    ]);
  });

  it("counts blank rows of the form for the place, but does not report them", () => {
    const draft = {
      ...valid,
      ingredientCategories: [{
        name: "",
        ingredients: [{ id: "a", name: "", amount: 1, unit: "" }, { id: "b", name: "", amount: 2, unit: "" }],
      }],
    };
    expect(validateRecipe(valid, draft)).toMatchObject([{ key: "ingredientNameRequired", position: 2 }]);
  });
});

describe("titleProblem", () => {
  it("picks the problem of the title", () => {
    const problems = validateRecipe({ ...valid, title: "", description: "x".repeat(5001) });
    expect(titleProblem(problems)?.key).toBe("titleRequired");
    expect(titleProblem([])).toBeUndefined();
  });
});

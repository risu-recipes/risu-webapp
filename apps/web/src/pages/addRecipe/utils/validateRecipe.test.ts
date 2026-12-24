import type { Step } from "../../../models/recipe";
import { describe, expect, it } from "vitest";
import { getDefaultRecipe } from "../../../models/recipe";
import { ingredientProblems, titleProblem, validateRecipe } from "./validateRecipe";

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
    expect(validateRecipe(recipe)[0]).toMatchObject({ path: "ingredientCategories.0.ingredients.0.name", field: "ingredientCategories", key: "tooLong", max: 200, ingredientId: "i" });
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
      { path: "ingredientCategories.1.ingredients.1.name", field: "ingredientCategories", key: "ingredientNameRequired", position: 3, ingredientId: "c" },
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

  it("asks for the text of a step that has only a timer or linked ingredients, by its place in the whole recipe", () => {
    const step = (id: string, patch: Partial<Step> = {}): Step => ({ id, text: "", ingredientRefs: [], ...patch });
    const draft = {
      ...valid,
      stepCategories: [
        { name: "", steps: [step("a", { text: "Boil." }), step("b", { timer: { seconds: 60 } })] },
        // The blank one is left out when saving
        { name: "Sauce", steps: [step("c"), step("d", { ingredientRefs: ["i1"] })] },
      ],
    };
    expect(validateRecipe(valid, draft)).toMatchObject([
      { path: "stepCategories.0.steps.1.text", key: "stepTextRequired", position: 2 },
      { path: "stepCategories.1.steps.1.text", key: "stepTextRequired", position: 4 },
    ]);
  });
});

describe("titleProblem", () => {
  it("picks the problem of the title", () => {
    const problems = validateRecipe({ ...valid, title: "", description: "x".repeat(5001) });
    expect(titleProblem(problems)?.key).toBe("titleRequired");
    expect(titleProblem([])).toBeUndefined();
  });
});

describe("ingredientProblems", () => {
  it("finds the ingredient of a problem also when a blank row before it is not sent", () => {
    const long = { id: "long", name: "x".repeat(201), amount: 1, unit: "y".repeat(101) };
    const payload = { ...valid, ingredientCategories: [{ name: "", ingredients: [long] }] };
    const draft = { ...valid, ingredientCategories: [{ name: "", ingredients: [{ id: "a", name: "", amount: 1, unit: "" }, long, { id: "b", name: "", amount: 3, unit: "" }] }] };
    const byId = ingredientProblems(validateRecipe(payload, draft));
    expect([...byId.keys()]).toEqual(["long", "b"]);
    // Only the first problem of an ingredient
    expect(byId.get("long")).toMatchObject({ key: "tooLong", max: 200 });
    expect(byId.get("b")?.key).toBe("ingredientNameRequired");
  });

  it("leaves out problems of the rest of the recipe", () => {
    expect(ingredientProblems(validateRecipe({ ...valid, title: "" })).size).toBe(0);
  });
});

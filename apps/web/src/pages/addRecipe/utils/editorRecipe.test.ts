import { describe, expect, it } from "vitest";
import { getDefaultRecipe } from "../../../models/recipe";
import { makeRecipe } from "../../../test/recipeFixtures";
import { buildEditRecipe, buildSavePayload, trimDescription, withoutBlankIngredients } from "./editorRecipe";

describe("buildEditRecipe", () => {
  it("keeps only the editable fields of the loaded recipe", () => {
    const result = buildEditRecipe(makeRecipe({ title: "Soup", visibility: "household", language: "de" }));
    expect(result).toMatchObject({ title: "Soup", visibility: "household", language: "de" });
    for (const key of ["id", "owner", "createdAt", "hasCover", "categories", "labelIds"]) {
      expect(result).not.toHaveProperty(key);
    }
  });

  it("gives ingredients without id one", () => {
    const loaded = makeRecipe({
      ingredientCategories: [{ name: "", ingredients: [{ id: "", name: "Salt", amount: 1, unit: "" }] }],
    });
    expect(buildEditRecipe(loaded).ingredientCategories[0].ingredients[0].id).not.toBe("");
  });

  it("keeps the ids of the steps", () => {
    const loaded = makeRecipe({
      stepCategories: [{ name: "", steps: [{ id: "keep", text: "Stir", ingredientRefs: [] }] }],
    });
    expect(buildEditRecipe(loaded).stepCategories[0].steps[0].id).toBe("keep");
  });
});

describe("withoutBlankIngredients", () => {
  it("drops the blank ingredients and keeps their groups", () => {
    const salt = { id: "a", name: "Salt", amount: 1, unit: "" };
    const recipe = { ...getDefaultRecipe(), ingredientCategories: [{ name: "", ingredients: [salt, { id: "b", name: " ", amount: 1, unit: "" }] }, { name: "", ingredients: [{ id: "c", name: "", amount: 0, unit: "" }] }] };
    expect(withoutBlankIngredients(recipe).ingredientCategories).toEqual([{ name: "", ingredients: [salt] }, { name: "", ingredients: [] }]);
  });

  it("gives the same recipe when there is nothing to drop", () => {
    const recipe = { ...getDefaultRecipe(), ingredientCategories: [{ name: "", ingredients: [{ id: "a", name: "", amount: 2, unit: "" }] }] };
    expect(withoutBlankIngredients(recipe)).toBe(recipe);
  });
});

describe("buildSavePayload", () => {
  it("cleans the sources without touching the input", () => {
    const edited = { ...getDefaultRecipe(), sources: [{ name: " A ", url: "" }, { name: "", url: "" }] };
    const payload = buildSavePayload(edited);
    expect(payload.sources).toEqual([{ name: "A", url: "" }]);
    expect(edited.sources).toHaveLength(2);
  });
});

describe("buildSavePayload rows", () => {
  const salt = { id: "i1", name: "Salt", amount: 1, unit: "g" };
  const stir = { id: "s1", text: "Stir", ingredientRefs: [] };
  const blank = { id: "i9", name: "", amount: 1, unit: "" };

  it("leaves out blank ingredient and step rows", () => {
    const payload = buildSavePayload({
      ...getDefaultRecipe(),
      ingredientCategories: [{ name: "", ingredients: [salt, { ...blank, name: "  " }, { ...blank, id: "i8", amount: 0 }] }],
      stepCategories: [{ name: "", steps: [stir, { ...stir, id: "s2", text: "" }] }],
    });
    expect(payload.ingredientCategories[0].ingredients).toEqual([salt]);
    expect(payload.stepCategories[0].steps).toEqual([stir]);
  });

  it("drops a group that lost all its rows, but keeps a named one", () => {
    const payload = buildSavePayload({
      ...getDefaultRecipe(),
      ingredientCategories: [{ name: "", ingredients: [{ ...blank }] }, { name: "Sauce", ingredients: [] }],
      stepCategories: [{ name: "", steps: [] }],
    });
    expect(payload.ingredientCategories).toEqual([{ name: "Sauce", ingredients: [] }]);
    expect(payload.stepCategories).toEqual([]);
  });
});

describe("buildSavePayload half-filled rows", () => {
  const stir = { id: "s1", text: "Stir", ingredientRefs: [] };

  it("keeps an ingredient without a name that has an amount, unit or description", () => {
    const rows = [
      { id: "i1", name: "", amount: 500, unit: "" },
      { id: "i2", name: "", amount: 1, unit: "g" },
      { id: "i3", name: " ", amount: 1, unit: "", info: "chopped" },
    ];
    const payload = buildSavePayload({ ...getDefaultRecipe(), ingredientCategories: [{ name: "", ingredients: rows }] });
    expect(payload.ingredientCategories[0].ingredients.map((i) => i.id)).toEqual(["i1", "i2", "i3"]);
  });

  it("keeps a step without text that links ingredients or has a picture", () => {
    const steps = [
      { id: "s1", text: "", ingredientRefs: ["i1"] },
      { id: "s2", text: "", ingredientRefs: [] },
      { id: "s3", text: " ", ingredientRefs: [] },
    ];
    const payload = buildSavePayload(
      {
        ...getDefaultRecipe(),
        ingredientCategories: [{ name: "", ingredients: [{ id: "i1", name: "Salt", amount: 1, unit: "" }] }],
        stepCategories: [{ name: "", steps }],
      },
      (stepId) => stepId === "s2"
    );
    expect(payload.stepCategories[0].steps.map((step) => step.id)).toEqual(["s1", "s2"]);
  });

  it("keeps a step without text that has a timer of its own or none", () => {
    const steps = [
      { id: "s1", text: "", ingredientRefs: [], timer: { seconds: 600 } },
      { id: "s2", text: "", ingredientRefs: [], timer: "off" as const },
      { id: "s3", text: "", ingredientRefs: [] },
    ];
    const payload = buildSavePayload({ ...getDefaultRecipe(), stepCategories: [{ name: "", steps }] });
    expect(payload.stepCategories[0].steps.map((step) => step.id)).toEqual(["s1", "s2"]);
  });

  it("gives a step that shares its id with another a new one", () => {
    const payload = buildSavePayload({ ...getDefaultRecipe(), stepCategories: [{ name: "", steps: [stir, { ...stir, text: "Serve" }] }] });
    const [first, second] = payload.stepCategories[0].steps;
    expect(first.id).toBe("s1");
    expect(second).toMatchObject({ text: "Serve" });
    expect(second.id).not.toBe("s1");
  });
});

describe("trimDescription", () => {
  const onion = { id: "1", name: "Onion", amount: 1, unit: "" };

  it("trims the description", () => {
    expect(trimDescription({ ...onion, info: " finely chopped " }).info).toBe("finely chopped");
  });

  it("leaves out an empty description", () => {
    expect(trimDescription({ ...onion, info: "  " })).toStrictEqual(onion);
    expect(trimDescription({ ...onion, info: "" })).not.toHaveProperty("info");
    expect(trimDescription(onion)).toEqual(onion);
  });

  it("is applied to every ingredient when saving", () => {
    const recipe = {
      ...getDefaultRecipe(),
      ingredientCategories: [{ name: "Main", ingredients: [{ ...onion, info: "" }, { ...onion, id: "2", info: "diced " }] }],
    };
    const [first, second] = buildSavePayload(recipe).ingredientCategories[0].ingredients;
    expect(first).not.toHaveProperty("info");
    expect(second.info).toBe("diced");
  });
});

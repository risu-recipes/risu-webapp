import { describe, expect, it } from "bun:test";
import { BundleTooLargeError, emptyBundle } from "./bundle";
import { addRecipe, dateOf, finishRecipe, maxBundleRecipes, minutes, starsOf } from "./recipeDraft";

describe("finishRecipe", () => {
  it("needs a title", () => {
    expect(finishRecipe({ title: "  " })).toBeNull();
    expect(finishRecipe({ title: 42 })!.fields.title).toBe("42");
  });

  it("keeps usable ids, makes up the others and maps references to them", () => {
    const finished = finishRecipe({
      title: "A",
      ingredientCategories: [{ name: "", ingredients: [{ id: "x", name: "Salt" }, { id: "x", name: "Pepper" }, { id: "bad id!", name: "Oil" }, { name: "" }] }],
      stepCategories: [{ name: "", steps: [{ id: "s1", text: "Season", ingredientRefs: ["x", "bad id!", "unknown"] }, { text: "" }] }],
    })!;
    const ids = finished.fields.ingredientCategories[0].ingredients.map((ingredient) => ingredient.id);
    expect(ids[0]).toBe("x");
    expect(new Set(ids).size).toBe(3);
    expect(finished.fields.stepCategories[0].steps).toHaveLength(1);
    expect(finished.fields.stepCategories[0].steps[0].ingredientRefs).toEqual(["x", ids[2]!]);
    expect(finished.stepIds.get("s1")).toBe("s1");
  });

  it("brings numbers into range and text to its limits", () => {
    const { fields } = finishRecipe({ title: "A\nB", difficulty: 9, prepTime: -5, cookingTime: "600", amountsTo: { amount: "2,5", unit: "x".repeat(50) }, note: "  Note \r\n line " })!;
    expect(fields).toMatchObject({ title: "A B", difficulty: 5, prepTime: 0, cookingTime: 600, amountsTo: { amount: 2.5 }, note: "Note \n line" });
    expect(fields.amountsTo.unit).toHaveLength(40);
  });

  it("keeps a valid language and leaves an unknown one to the server's default", () => {
    expect(finishRecipe({ title: "A", language: "de" })!.fields.language).toBe("de");
    expect(finishRecipe({ title: "A", language: "Klingon!" })!.fields.language).toBeUndefined();
  });

  it("keeps an ingredient's food when it has the shape of one; the server drops ids it does not know when it saves", () => {
    const { fields } = finishRecipe({ title: "A", ingredientCategories: [{ name: "", ingredients: [{ name: "Onion", food: "onion" }, { name: "Pepper", food: "none" }, { name: "Salt", food: "Not An Id" }, { name: "Oil", food: 7 }] }] })!;
    expect(fields.ingredientCategories[0].ingredients.map((ingredient) => ingredient.food)).toEqual(["onion", "none", undefined, undefined]);
  });

  it("drops a timer the API would refuse", () => {
    const { fields } = finishRecipe({ title: "A", stepCategories: [{ name: "", steps: [{ text: "Wait", timer: { seconds: -1 } }, { text: "Bake", timer: { seconds: 600 } }] }] })!;
    expect(fields.stepCategories[0].steps.map((step) => step.timer)).toEqual([undefined, { seconds: 600 }]);
  });

  it("takes lists of the wrong shape as empty instead of failing", () => {
    // A format may pass on the file's object as it is, so the types promise nothing here
    const drafts = [
      { title: "A", ingredientCategories: [{ name: "Sauce" }], stepCategories: [{ name: "Steps", steps: "Stir" }] },
      { title: "A", ingredientCategories: [null, 3, "x"], stepCategories: [null], sources: [null, "web"] },
      { title: "A", ingredientCategories: "flour", stepCategories: { steps: [] }, sources: "web", amountsTo: "4 plates" },
      { title: "A", ingredientCategories: [{ name: "", ingredients: [null, { name: "Salt" }] }], stepCategories: [{ name: "", steps: [null, { text: "Stir" }] }], sources: [{ name: "Web", url: "" }] },
    ] as unknown as Parameters<typeof finishRecipe>[0][];
    const finished = drafts.map((draft) => finishRecipe(draft)!.fields);
    expect(finished.slice(0, 3).map(({ ingredientCategories, stepCategories, sources }) => [ingredientCategories, stepCategories, sources])).toEqual([[[], [], []], [[], [], []], [[], [], []]]);
    expect(finished[2].amountsTo).toEqual({ amount: 0, unit: "" });
    expect(finished[3].ingredientCategories[0].ingredients.map((ingredient) => ingredient.name)).toEqual(["Salt"]);
    expect(finished[3].stepCategories[0].steps.map((step) => step.text)).toEqual(["Stir"]);
    expect(finished[3].sources).toEqual([{ name: "Web", url: "" }]);
  });
});

describe("addRecipe", () => {
  it("keeps keys unique, moves step pictures to the kept step ids and counts unreadable recipes", () => {
    const bundle = emptyBundle();
    const picture = async () => new Uint8Array([1]);
    addRecipe(bundle, { title: "A" }, { key: "k" });
    const second = addRecipe(bundle, { title: "B", stepCategories: [{ name: "", steps: [{ id: "bad id!", text: "Go" }] }] }, { key: "k", stepPictures: { "bad id!": picture, "gone": picture }, rating: 0, categories: [" Dinner ", "Dinner", ""] })!;
    addRecipe(bundle, { title: "" });
    expect(bundle.recipes.map((recipe) => recipe.key)).toEqual(["k", "k-2"]);
    expect(Object.keys(second.stepPictures)).toEqual([second.fields.stepCategories[0].steps[0].id]);
    expect(second).toMatchObject({ rating: null, categories: ["Dinner"] });
    expect(bundle.warnings).toEqual({ recipe_unreadable: 1 });
  });

  it("does not give out a key that looks like a numbered one twice", () => {
    const bundle = emptyBundle();
    ["k", "k-2", "k", "k"].forEach((key) => addRecipe(bundle, { title: "A" }, { key }));
    expect(bundle.recipes.map((recipe) => recipe.key)).toEqual(["k", "k-2", "k-3", "k-4"]);
  });

  it("takes as many recipes as allowed without slowing down, and refuses one more", () => {
    const bundle = emptyBundle();
    const start = performance.now();
    for (let index = 0; index < maxBundleRecipes; index++) {
      addRecipe(bundle, { title: "A" }, { key: "same" });
    }
    // Under a second; with a search through all earlier keys for each recipe it took minutes
    expect(performance.now() - start).toBeLessThan(20_000);
    expect(new Set(bundle.recipes.map((recipe) => recipe.key)).size).toBe(maxBundleRecipes);
    expect(() => addRecipe(bundle, { title: "A" })).toThrow(BundleTooLargeError);
  }, 30_000);
});

describe("dates, stars and minutes", () => {
  it("read the dates other apps write and refuse future ones", () => {
    const now = new Date("2026-12-21T00:00:00Z");
    expect(dateOf("2012-09-05 13:03:36", now)).toEqual(new Date("2012-09-05T13:03:36"));
    expect(dateOf("2021-05-23T17:10:25+0000", now)).toEqual(new Date("2021-05-23T17:10:25Z"));
    expect(dateOf("2030-01-01", now)).toBeNull();
    expect(dateOf("yesterday", now)).toBeNull();
    expect(dateOf(undefined, now)).toBeNull();
  });

  it("read stars from 1 to 5, and 0 as none", () => {
    expect([0, 0.4, 1, 4.5, "3", 9, "x", null].map(starsOf)).toEqual([null, null, 1, 5, 3, 5, null, null]);
  });

  it("turn minutes into seconds", () => {
    expect([10, "5", -3, "x"].map(minutes)).toEqual([600, 300, 0, 0]);
  });
});

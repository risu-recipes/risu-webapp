import { describe, expect, it } from "bun:test";
import { photoWithGps } from "../../../../test/images";
import { readImport, zipOf } from "../../../../test/zips";

const recipe = (id: string, title: string, extra: Record<string, unknown> = {}) => ({
  id,
  title,
  language: "de",
  visibility: "public",
  rating: 4,
  createdAt: "2025-02-01T10:00:00.000Z",
  ingredientCategories: [{ name: "", ingredients: [{ id: "i1", name: "Rice", amount: 1, unit: "cup" }] }],
  stepCategories: [{ name: "", steps: [{ id: "s1", text: "Cook", ingredientRefs: ["i1"] }] }],
  categoryIds: ["c1"],
  coverFile: null,
  stepPictureFiles: {},
  ...extra,
});

const exportJson = {
  formatVersion: 2,
  exportedAt: "2026-12-01T08:00:00.000Z",
  profile: { displayName: "Alice", username: "alice" },
  recipes: [
    recipe("r1", "Risotto", { coverFile: "pictures/recipes/r1/cover.webp", stepPictureFiles: { s1: "pictures/recipes/r1/steps/s1.webp" } }),
    recipe("r2", "Paella", { coverFile: "pictures/recipes/r2/missing.webp" }),
  ],
  categories: [{ id: "c1", name: "Dinner" }],
  labels: [{ id: "l1", text: "Favourite" }, { id: "l2", text: "Try" }],
  labelAssignments: [{ recipeId: "r1", labelId: "l1" }, { recipeId: "other", labelId: "l2" }],
  cooked: [{ recipeId: "r1", cookedAt: "2026-11-01T18:00:00.000Z" }, { recipeId: "other", cookedAt: "2026-11-02T18:00:00.000Z" }],
  saved: [{ recipeId: "other", title: "Someone's" }],
  savedCollections: [{ collectionId: "x" }],
  ratings: [{ recipeId: "other", rating: 5 }],
  collections: [{ name: "Rice", description: "", recipeIds: ["r1", "other", "r2"] }],
  shoppingList: { recipes: [{ recipeId: "r1", recipeTitle: "Risotto", amountMultiplier: 2, amountsTo: { amount: 2, unit: "plates" }, items: [{ ingredientId: "i1", name: "Rice", amount: 1, unit: "cup", scales: true, checked: false }] }], manual: [{ ingredientId: null, name: "Wine", amount: null, unit: "", scales: false, checked: true }] },
  mealPlan: {
    fillDays: 5,
    // A setting plans had once; exports from then still have it
    showPastDays: true,
    slots: [{ id: "sl1", name: "Dinner", key: "dinner", position: 0 }],
    rules: [{ name: "Rice night", slotIds: ["sl1"], weekdays: [3], categoryIds: ["c1"], labelId: "l1", labelScope: "own", maxTotalMinutes: 30, maxDifficulty: null, noRepeatDays: 7, notCookedDays: null }],
    entries: [{ date: "2026-12-02", slotId: "sl1", title: "Risotto", recipeId: "r1", servings: 2, note: "", source: { type: "rule", ruleName: "Rice night" } }],
  },
  notifications: [{ id: "n1" }],
  reports: [{ id: "rp1" }],
  webhooks: [{ id: "w1", url: "https://hooks.example.com" }],
  shareLinks: [{ id: "sh1" }],
};

describe("Risu export", () => {
  it("reads recipes with their pictures, labels and categories by name, and what goes with them", async () => {
    const photo = await photoWithGps();
    const collections = [{ name: "Rice", description: "", recipeIds: ["r1", "other", "r2"], coverFile: "pictures/collections/k1/cover.webp" }, { name: "Plain", description: "", recipeIds: [] }];
    const zip = await zipOf({ "export.json": { ...exportJson, collections }, "pictures/recipes/r1/cover.webp": photo, "pictures/recipes/r1/steps/s1.webp": photo, "pictures/collections/k1/cover.webp": photo });
    const { format, bundle, pictures } = await readImport("risu-export-alice-2026-12-01.zip", zip);
    expect(format).toBe("risu-export");
    expect(bundle!.source).toEqual({ name: "Alice", exportedAt: "2026-12-01T08:00:00.000Z" });
    const [risotto, paella] = bundle!.recipes;
    expect(risotto).toMatchObject({ key: "r1", categories: ["Dinner"], labels: ["Favourite"], rating: 4, createdAt: new Date("2025-02-01T10:00:00.000Z"), fields: { title: "Risotto", language: "de" } });
    expect(risotto.fields.stepCategories[0].steps[0]).toMatchObject({ id: "s1", ingredientRefs: ["i1"] });
    expect(pictures.get("Risotto/cover")).toEqual(photo);
    expect(pictures.get("Risotto/s1")).toEqual(photo);
    expect(paella.cover).toBeNull();
    expect(bundle!.warnings).toEqual({ picture_unreadable: 1 });
    expect(bundle!.collections).toMatchObject([{ name: "Rice", description: "", recipeKeys: ["r1", "r2"] }, { name: "Plain", recipeKeys: [], cover: null }]);
    expect(pictures.get("collection Rice/cover")).toEqual(photo);
    expect(bundle!.cooked).toEqual([{ recipeKey: "r1", cookedAt: new Date("2026-11-01T18:00:00.000Z") }]);
    // Others' recipes and saved references stay on the old server
    expect(bundle!.references).toEqual({ savedRecipes: 1, savedCollections: 1, otherEntries: 3 });
    expect(bundle!.mealPlan).toMatchObject({ fillDays: 5, slots: [{ key: "sl1", mealSlot: "dinner" }], rules: [{ categoryNames: ["Dinner"], labelText: "Favourite" }], entries: [{ recipeKey: "r1", slotKey: "sl1", sourceType: "rule" }] });
    expect(bundle!.shoppingList).toMatchObject({ recipes: [{ recipeKey: "r1", amountMultiplier: 2, partial: false }], manual: [{ name: "Wine", checked: true }] });
    // Notifications, reports, webhooks and share links belong to the old server and are not read
    expect(JSON.stringify(bundle)).not.toContain("hooks.example.com");
  });

  it("reads using up ingredients from the plan, and takes it as on when an older export has no such field", async () => {
    const older = await readImport("export.zip", await zipOf({ "export.json": exportJson }));
    expect(older.bundle!.mealPlan).toMatchObject({ useUpIngredients: true });
    const off = await readImport("export.zip", await zipOf({ "export.json": { ...exportJson, mealPlan: { ...exportJson.mealPlan, useUpIngredients: false } } }));
    expect(off.bundle!.mealPlan).toMatchObject({ useUpIngredients: false });
  });

  it("only reads pictures the zip holds, never paths outside it", async () => {
    const zip = await zipOf({ "export.json": { ...exportJson, recipes: [recipe("r1", "Risotto", { coverFile: "../../etc/passwd" })] } });
    const { bundle } = await readImport("export.zip", zip);
    expect(bundle!.recipes[0].cover).toBeNull();
  });

  it("reads a recipe with lists of the wrong shape without them, and the rest of the file as usual", async () => {
    const broken = [
      recipe("b1", "Sauce", { ingredientCategories: [{ name: "Sauce" }] }),
      recipe("b2", "Nulls", { ingredientCategories: [null], stepCategories: [null] }),
      recipe("b3", "Web", { sources: "web" }),
      recipe("b4", "", { ingredientCategories: [{ name: "Sauce" }] }),
    ];
    const zip = await zipOf({ "export.json": { ...exportJson, recipes: [...broken, recipe("r1", "Risotto")] } });
    const { bundle } = await readImport("export.zip", zip);
    expect(bundle!.recipes.map((entry) => [entry.key, entry.fields.ingredientCategories.length, entry.fields.sources.length])).toEqual([["b1", 0, 0], ["b2", 0, 0], ["b3", 1, 0], ["r1", 1, 0]]);
    // The one without a title cannot become a recipe and is counted as unreadable
    expect(bundle!.warnings).toEqual({ recipe_unreadable: 1 });
  });

  it("keeps a plan of an edited file within what the app can show and save again", async () => {
    const entry = exportJson.mealPlan.entries[0];
    const mealPlan = {
      ...exportJson.mealPlan,
      fillDays: 0,
      slots: Array.from({ length: 10 }, (_, index) => ({ id: `sl${index}`, name: `Slot ${index}`, key: null, position: 10 - index })),
      rules: [{ ...exportJson.mealPlan.rules[0], noRepeatDays: 0, maxTotalMinutes: 99_999 }],
      entries: [{ ...entry, date: "2026-12-99" }, { ...entry, date: "2026-12-03", servings: 0, note: "n".repeat(400) }],
    };
    const { bundle } = await readImport("export.zip", await zipOf({ "export.json": { ...exportJson, mealPlan } }));
    expect(bundle!.mealPlan!.fillDays).toBe(7);
    expect(bundle!.mealPlan!.slots.map((slot) => slot.name)).toEqual(["Slot 9", "Slot 8", "Slot 7", "Slot 6", "Slot 5", "Slot 4", "Slot 3", "Slot 2"]);
    expect(bundle!.mealPlan!.rules).toMatchObject([{ noRepeatDays: null, maxTotalMinutes: null }]);
    expect(bundle!.mealPlan!.entries.map((kept) => [kept.date, kept.servings, kept.note.length])).toEqual([["2026-12-03", null, 300]]);
  });

  it("reads the dietary needs of rules, which older exports do not have", async () => {
    const [rule] = exportJson.mealPlan.rules;
    const rules = [rule, { ...rule, diet: "vegan", avoids: ["nuts", "celery"], ignoreDietaryNeeds: true }, { ...rule, diet: "breatharian", avoids: "all", ignoreDietaryNeeds: "yes" }];
    const { bundle } = await readImport("export.zip", await zipOf({ "export.json": { ...exportJson, mealPlan: { ...exportJson.mealPlan, rules } } }));
    const none = { diet: null, avoids: [], ignoreDietaryNeeds: false };
    expect(bundle!.mealPlan!.rules).toMatchObject([none, { diet: "vegan", avoids: ["nuts", "celery"], ignoreDietaryNeeds: true }, none]);
  });

  it("leaves out what is wrong about recipes from elsewhere, and keeps the meal's title", async () => {
    const peerKey = "k".repeat(43);
    const pie = { id: "1", title: "Pie", description: "", language: "en", difficulty: 1, prepTime: 0, cookingTime: 0, ownerName: "Mia", categories: [], stars: { average: null, count: 0 }, hasCover: true, coverPosition: { x: 50, y: 50 }, imageVersion: 0, createdAt: "2026-12-01T08:00:00.000Z", updatedAt: "2026-12-01T08:00:00.000Z", amountsTo: { amount: 0, unit: "" }, ingredientCategories: [], stepCategories: [], note: "", sources: [], stepPictureIds: [] };
    const copy = { server: { key: peerKey, name: "Mia's kitchen" }, originalUrl: null, recipe: pie };
    const copies = [copy, { ...copy, originalUrl: "javascript:alert(1)" }, { ...copy, server: { key: "../admin", name: "x" } }, { ...copy, recipe: { ...pie, id: "../1" } }, { ...copy, recipe: { ...pie, title: 5 } }];
    const [entry] = exportJson.mealPlan.entries;
    const cooked = { id: "c1", serverKey: peerKey, recipeId: "1", title: "Pie", cookedAt: "2026-11-01T18:00:00.000Z" };
    const data = {
      ...exportJson,
      cookedElsewhere: [cooked, { ...cooked, serverKey: "a/b" }, { ...cooked, recipeId: "../1" }, { ...cooked, cookedAt: "soon" }, { ...cooked, cookedAt: "9999-01-01T00:00:00.000Z" }],
      shoppingList: { manual: [], recipes: [`${peerKey}/1`, "a/b/c", "x"].map((outsideRef) => ({ ...exportJson.shoppingList.recipes[0], recipeId: null, outsideRef })) },
      mealPlan: { ...exportJson.mealPlan, entries: copies.map((copy, index) => ({ ...entry, date: `2026-12-0${index + 1}`, title: "Pie", recipeId: null, copy })) },
    };
    const { bundle } = await readImport("export.zip", await zipOf({ "export.json": data }));
    const read = { server: copy.server, originalUrl: null, pictures: null, recipe: { id: "1", title: "Pie" } };
    expect(bundle!.mealPlan!.entries).toMatchObject([read, read, null, null, null].map((outside) => ({ title: "Pie", outside })));
    expect(bundle!.cookedElsewhere).toEqual([{ peerKey, recipeId: "1", title: "Pie", cookedAt: new Date(cooked.cookedAt) }]);
    expect(bundle!.shoppingList!.recipes.map(({ outsideRef }) => outsideRef)).toEqual([`${peerKey}/1`, null, null]);
  });

  it("reads exports with daily needs", async () => {
    // The daily needs are not imported; the rest of the file is
    const nutritionProfile = { formula: "male", birthYear: 1990, heightCm: 180, weightKg: 78, activity: "light", goalPercent: -10, ownKcal: null, updatedAt: "2026-12-01T08:00:00.000Z" };
    const { format, bundle } = await readImport("risu-export.zip", await zipOf({ "export.json": { ...exportJson, nutritionProfile } }));
    expect(format).toBe("risu-export");
    expect(bundle!.recipes.map((recipe) => recipe.fields.title)).toEqual(["Risotto", "Paella"]);
  });

  it("is not taken for a zip whose export.json is no Risu export", async () => {
    expect((await readImport("x.zip", await zipOf({ "export.json": { hello: 1 } }))).format).toBeUndefined();
  });
});

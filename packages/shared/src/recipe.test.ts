import { discoverQuerySchema, discoverSortOf, isServingsUnit, nutritionPer, ratingInputSchema, recipeInputSchema, recipeListQuerySchema, roundKcal } from "./recipe";

const minimal = { title: "Soup", language: "en" };

describe("recipeInputSchema", () => {
  it("fills defaults for everything but title and language", () => {
    expect(recipeInputSchema.parse(minimal)).toEqual({
      title: "Soup",
      language: "en",
      description: "",
      visibility: "private",
      difficulty: 0,
      rating: null,
      prepTime: 0,
      cookingTime: 0,
      amountsTo: { amount: 0, unit: "" },
      ingredientCategories: [],
      stepCategories: [],
      note: "",
      sources: [],
      categoryIds: [],
    });
  });

  it("drops duplicate category ids", () => {
    expect(recipeInputSchema.parse({ ...minimal, categoryIds: ["a", "b", "a"] }).categoryIds).toEqual(["a", "b"]);
  });

  it("requires a title and a language", () => {
    expect(recipeInputSchema.safeParse({ language: "en" }).success).toBe(false);
    expect(recipeInputSchema.safeParse({ title: "  ", language: "en" }).success).toBe(false);
    expect(recipeInputSchema.safeParse({ title: "Soup" }).success).toBe(false);
  });

  it.each(["en", "de", "pt-BR", "zh-Hans"])("accepts the language %s", (language) => {
    expect(recipeInputSchema.safeParse({ ...minimal, language }).success).toBe(true);
  });

  it.each(["", "english", "EN", "e", "en_US"])("rejects the language %j", (language) => {
    expect(recipeInputSchema.safeParse({ ...minimal, language }).success).toBe(false);
  });

  it("generates ids for steps and ingredients without one and keeps given ids", () => {
    const parsed = recipeInputSchema.parse({
      ...minimal,
      ingredientCategories: [{ ingredients: [{ name: "Flour", amount: 200, unit: "g" }, { id: "i2", name: "Salt" }] }],
      stepCategories: [{ name: "", steps: [{ text: "Mix" }, { id: "s2", text: "Bake", ingredientRefs: ["i2"] }] }],
    });
    const [first, second] = parsed.stepCategories[0].steps;
    expect(first.id).toBeTruthy();
    expect(first.ingredientRefs).toEqual([]);
    expect(second).toEqual({ id: "s2", text: "Bake", ingredientRefs: ["i2"] });
    expect(parsed.ingredientCategories[0].ingredients[0].id).toBeTruthy();
    expect(parsed.ingredientCategories[0].ingredients[1].id).toBe("i2");
  });

  it.each(["", "../cover", "a b", "a.b", "x".repeat(65)])("rejects the step and ingredient id %j", (id) => {
    expect(recipeInputSchema.safeParse({ ...minimal, stepCategories: [{ steps: [{ id, text: "Mix" }] }] }).success).toBe(false);
    expect(recipeInputSchema.safeParse({ ...minimal, ingredientCategories: [{ ingredients: [{ id, name: "Salt" }] }] }).success).toBe(false);
  });

  it("accepts uuids and short ids for steps and ingredients", () => {
    const id = crypto.randomUUID();
    expect(recipeInputSchema.safeParse({ ...minimal, stepCategories: [{ steps: [{ id, text: "Mix" }, { id: "s_2", text: "Bake" }] }] }).success).toBe(true);
    expect(recipeInputSchema.safeParse({ ...minimal, ingredientCategories: [{ ingredients: [{ id: "x".repeat(64), name: "Salt" }] }] }).success).toBe(true);
  });

  it("rejects duplicate step ids, also across groups", () => {
    const result = recipeInputSchema.safeParse({
      ...minimal,
      stepCategories: [{ steps: [{ id: "a", text: "1" }] }, { steps: [{ id: "a", text: "2" }] }],
    });
    expect(result.success).toBe(false);
  });

  it("rejects duplicate ingredient ids, also across groups", () => {
    const result = recipeInputSchema.safeParse({
      ...minimal,
      ingredientCategories: [{ ingredients: [{ id: "a", name: "Flour" }] }, { ingredients: [{ id: "a", name: "Salt" }] }],
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]).toMatchObject({ path: ["ingredientCategories"], message: "Ingredient ids must be unique" });
  });

  it("limits the length of an ingredient reference like an id", () => {
    const step = (ref: string) => ({ ...minimal, stepCategories: [{ steps: [{ text: "Mix", ingredientRefs: [ref] }] }] });
    expect(recipeInputSchema.safeParse(step("x".repeat(64))).success).toBe(true);
    expect(recipeInputSchema.safeParse(step("x".repeat(65))).success).toBe(false);
  });

  it("limits rating and difficulty", () => {
    expect(recipeInputSchema.safeParse({ ...minimal, rating: 0 }).success).toBe(false);
    expect(recipeInputSchema.safeParse({ ...minimal, rating: 6 }).success).toBe(false);
    expect(recipeInputSchema.safeParse({ ...minimal, rating: 5, difficulty: 5 }).success).toBe(true);
    expect(recipeInputSchema.safeParse({ ...minimal, difficulty: 6 }).success).toBe(false);
  });

  it("rejects an unknown visibility and negative times", () => {
    expect(recipeInputSchema.safeParse({ ...minimal, visibility: "friends" }).success).toBe(false);
    expect(recipeInputSchema.safeParse({ ...minimal, prepTime: -1 }).success).toBe(false);
  });

  it("drops fields it does not know, like the old status and image", () => {
    const parsed = recipeInputSchema.parse({ ...minimal, status: "verified", image: "https://x.test/a.jpg", id: "x" });
    expect(parsed).not.toHaveProperty("status");
    expect(parsed).not.toHaveProperty("image");
    expect(parsed).not.toHaveProperty("id");
  });
});

describe("recipeListQuerySchema", () => {
  it("defaults to my newest recipes", () => {
    expect(recipeListQuerySchema.parse({})).toEqual({ scope: "mine", sort: "newest", page: 1, pageSize: 50 });
  });

  it("sorts Discover by rating, by the best match while searching, or as asked", () => {
    expect(discoverQuerySchema.parse({})).toEqual({ page: 1, pageSize: 50, from: "here" });
    expect(discoverSortOf({})).toBe("rating");
    expect(discoverSortOf({ q: " " })).toBe("rating");
    expect(discoverSortOf({ q: "soup" })).toBe("relevance");
    expect(discoverSortOf({ q: "soup", sort: "newest" })).toBe("newest");
  });

  it("rejects unknown scopes and sorts", () => {
    expect(recipeListQuerySchema.safeParse({ scope: "everything" }).success).toBe(false);
    expect(recipeListQuerySchema.safeParse({ sort: "popular" }).success).toBe(false);
  });
});

describe("recipeListQuerySchema library", () => {
  it("takes scope all with an own or saved source", () => {
    expect(recipeListQuerySchema.parse({ scope: "all", source: "saved" })).toMatchObject({ scope: "all", source: "saved" });
    expect(recipeListQuerySchema.safeParse({ scope: "all", source: "other" }).success).toBe(false);
  });
});

describe("recipeListQuerySchema filters", () => {
  it("takes a time in seconds and a level of difficulty", () => {
    expect(recipeListQuerySchema.parse({ totalTimeUnder: "1800", difficulty: "easy" })).toMatchObject({ totalTimeUnder: 1800, difficulty: "easy" });
    expect(recipeListQuerySchema.safeParse({ totalTimeUnder: "0" }).success).toBe(false);
    expect(recipeListQuerySchema.safeParse({ difficulty: "1" }).success).toBe(false);
  });

  it("takes a category and a label id", () => {
    expect(recipeListQuerySchema.parse({ category: "c1", label: "l1" })).toMatchObject({ category: "c1", label: "l1" });
    expect(recipeListQuerySchema.parse({})).not.toHaveProperty("category");
  });

  it("rejects an empty filter", () => {
    expect(recipeListQuerySchema.safeParse({ category: "" }).success).toBe(false);
  });
});

describe("ratingInputSchema", () => {
  it("takes whole stars from 1 to 5", () => {
    for (const stars of [1, 3, 5]) {
      expect(ratingInputSchema.safeParse({ stars }).success).toBe(true);
    }
    for (const stars of [0, 6, 2.5, "4", undefined]) {
      expect(ratingInputSchema.safeParse({ stars }).success).toBe(false);
    }
  });

  it("is a listing sort", () => {
    expect(recipeListQuerySchema.parse({ sort: "rating" }).sort).toBe("rating");
  });
});

describe("isServingsUnit", () => {
  it("knows the words for servings in English and German, whatever the case", () => {
    for (const unit of ["servings", "Serving", " Portionen ", "Personen", "people"]) expect(isServingsUnit(unit)).toBe(true);
    for (const unit of ["", "cake", "g", "Stück"]) expect(isServingsUnit(unit)).toBe(false);
  });
});

describe("nutritionPer", () => {
  it("is per serving for servings and for a number without a unit, per unit for anything else, and the whole recipe for nothing", () => {
    expect(nutritionPer({ amount: 4, unit: "Portionen" })).toBe("serving");
    expect(nutritionPer({ amount: 4, unit: "" })).toBe("serving");
    expect(nutritionPer({ amount: 12, unit: "cookies" })).toBe("unit");
    expect(nutritionPer({ amount: 0, unit: "servings" })).toBe("recipe");
  });

  it("is the whole recipe when it makes a weight or volume, which is no count, and per unit for counted units", () => {
    for (const unit of ["g", "kg", "ml", "l", "Liter", "cups", "oz."]) expect(nutritionPer({ amount: 500, unit })).toBe("recipe");
    for (const unit of ["slices", "Stück", "pieces"]) expect(nutritionPer({ amount: 8, unit })).toBe("unit");
  });
});

describe("roundKcal", () => {
  it("rounds to whole kcal under 100 and to tens from there", () => {
    expect(roundKcal(0.6)).toBe(1);
    expect(roundKcal(4.5)).toBe(5);
    expect(roundKcal(99.4)).toBe(99);
    expect(roundKcal(99.6)).toBe(100);
    expect(roundKcal(104)).toBe(100);
    expect(roundKcal(525)).toBe(530);
  });
});

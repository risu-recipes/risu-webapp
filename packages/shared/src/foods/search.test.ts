import { describe, expect, it } from "vitest";
import { foodLanguageOf, foodNamedInside, foodNameIn, foodPictureName, searchFoods, searchNameAndWords, textAfterPick } from "./search";
import { testFoods } from "./testFoods";

const ids = (text: string, options: Parameters<typeof searchFoods>[2] = {}) => searchFoods(testFoods, text, { language: "en", ...options }).map(({ food }) => food.id);

describe("searching foods", () => {
  it("puts names that start with the text first, then names with a word that does, then other spellings", () => {
    expect(ids("oni")).toEqual(["onion", "onion-powder", "red-onion", "spring-onion", "nigella-seeds"]);
  });

  it("ranks foods used often higher within a tier", () => {
    const uses: Record<string, number> = { "spring-onion": 9, "red-onion": 3 };
    expect(ids("oni", { usesOf: (food) => uses[food.id] ?? 0 })).toEqual(["onion", "onion-powder", "spring-onion", "red-onion", "nigella-seeds"]);
  });

  it("says which other spelling matched", () => {
    expect(searchFoods(testFoods, "scall", { language: "en" })).toEqual([{ food: testFoods.find((food) => food.id === "spring-onion"), alsoKnownAs: "scallion" }]);
    expect(searchFoods(testFoods, "black on", { language: "en" })[0].alsoKnownAs).toBe("black onion seeds");
  });

  it("finds names of the other language", () => {
    expect(ids("zwieb")).toContain("onion");
    expect(searchFoods(testFoods, "zwiebel", { language: "en" })[0].alsoKnownAs).toBe("Zwiebel");
  });

  it("searches in the recipe's language first", () => {
    expect(ids("zwie", { language: "de" }).slice(0, 2)).toEqual(["onion", "onion-powder"]);
    expect(searchFoods(testFoods, "zwie", { language: "de" })[0].alsoKnownAs).toBeUndefined();
  });

  it("ignores case and accents", () => {
    expect(ids("JALAPENO")).toEqual(["jalapeno"]);
    expect(ids("creme")).toEqual(["creme-fraiche"]);
  });

  it("stops at the limit and finds nothing for blank text", () => {
    expect(ids("o", { limit: 6 })).toHaveLength(6);
    expect(ids("  ")).toEqual([]);
    expect(ids("xyz")).toEqual([]);
  });
});

describe("searching foods many times", () => {
  it("gives the same results again and follows a food that was replaced with new names", () => {
    expect(ids("oni")).toEqual(ids("oni"));
    const renamed = testFoods.map((food) => (food.id === "spring-onion" ? { ...food, names: { ...food.names, en: { name: "Salad onion", plural: "Salad onions", spellings: ["scallion"] } } } : food));
    expect(searchFoods(renamed, "salad o", { language: "en" }).map(({ food }) => food.id)).toEqual(["spring-onion"]);
    expect(ids("salad o")).toEqual([]);
  });

  it("searches a list of a thousand foods quickly enough to run on every key", () => {
    const many = Array.from({ length: 1000 }, (_, index) => ({ ...testFoods[index % testFoods.length], id: `food-${index}` }));
    searchFoods(many, "r", { language: "en" });
    const started = performance.now();
    for (const text of ["r", "re", "red", "red o", "red on", "red oni", "red onio", "red onion"]) searchFoods(many, text, { language: "en", limit: 6 });
    // Generous for slow machines: folding every name on each search took several times this
    expect(performance.now() - started).toBeLessThan(250);
  });
});

describe("searching a name and then its words", () => {
  it("searches the whole name first, then each word from the last one, each food once", () => {
    const found = searchNameAndWords(testFoods, "fresh garlic, minced", { language: "en", limit: 3 }).map(({ food }) => food.id);
    expect(found[0]).toBe("garlic");
    expect(new Set(found).size).toBe(found.length);
    expect(found.length).toBeLessThanOrEqual(3);
    expect(searchNameAndWords(testFoods, "Hähnchen mit Zwiebel", { language: "de", limit: 2 }).map(({ food }) => food.id)).toEqual(["onion", "onion-powder"]);
  });
});

describe("the food named inside a text", () => {
  it("finds the longest name or spelling of any language inside it, of at least four letters", () => {
    expect(foodNamedInside(testFoods, "Fresh scallions, sliced")?.id).toBe("spring-onion");
    expect(foodNamedInside(testFoods, "Rote Frühlingszwiebeln vom Markt")?.id).toBe("spring-onion");
    expect(foodNamedInside(testFoods, "big red onion rings")?.id).toBe("red-onion");
    expect(foodNamedInside(testFoods, "Zzyzx")).toBeUndefined();
  });
});

describe("the language of food names", () => {
  it("uses the recipe's language when foods have names in it, else English", () => {
    expect(foodLanguageOf("de")).toBe("de");
    expect(foodLanguageOf("de-AT")).toBe("de");
    expect(foodLanguageOf("fr")).toBe("en");
    expect(foodLanguageOf(undefined)).toBe("en");
    expect(foodNameIn(testFoods[1], "de")).toBe("Rote Zwiebel");
  });
});

describe("the name of a food's picture", () => {
  it("is the food's own picture name, else its English name", () => {
    const onion = testFoods[0];
    expect(foodPictureName({ ...onion, image: "Brown Onion" })).toBe("Brown Onion");
    expect(foodPictureName({ ...onion, image: null })).toBe("Onion");
    expect(foodPictureName(onion)).toBe("Onion");
  });
});

describe("the text after picking a suggestion", () => {
  it.each([
    ["oni", "Onion", "Onion"],
    ["Oni", "Onion", "Onion"],
    ["oni", "Red onion", "Red onion"],
    ["red oni", "Red onion", "Red onion"],
    ["r o", "Red onion", "Red onion"],
    ["scall", "scallion", "Scallion"],
    ["onions from the garden", "Onion", "onions from the garden"],
    ["onion soup", "Onion", "onion soup"],
    ["onion red", "Red onion", "onion red"],
    ["", "Onion", ""],
  ])("%j picking %j gives %j", (typed, picked, expected) => {
    expect(textAfterPick(typed, picked)).toBe(expected);
  });
});

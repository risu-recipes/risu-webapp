import type { FoodInput } from "./foodApi";
import type { FoodLanguage } from "./foodLanguage";
import { describe, expect, it, vi } from "vitest";
import { linesByAisle, mergeItems } from "../shoppingMerge";
import { foodInputSchema } from "./foodApi";
import { foodListProblems, foodSchema } from "./foodData";
import { gramsOf } from "./grams";
import { createFoodMatcher } from "./matcher";
import { foldedFoodNames, foodLanguageOf, foodNameIn, foodPictureName, mapNames, searchFoods } from "./search";

/*
 * What adding a food language takes: its code and how it writes ingredient names, nothing else. French stands in for
 * it here; the foods have names in it only where someone translated them.
 */
vi.mock("./foodLanguage", async (importOriginal) => ({ ...(await importOriginal<object>()), foodLanguages: ["en", "de", "fr"] }));
vi.mock("./languages", async (importOriginal) => {
  const { foodMatchLanguages } = await importOriginal<typeof import("./languages")>();
  const fr = {
    code: "fr",
    preparationWords: ["haché", "émincé"],
    fillerWords: ["gros", "frais"],
    keptWords: ["séché"],
    tailWords: ["gousses"],
    joinWords: ["et"],
    alternativeWords: ["ou"],
    trailingFillerWords: [],
    connectorWords: ["de"],
    hasCapitalNouns: false,
    singulars: (word: string) => (word.endsWith("s") ? [word.slice(0, -1)] : []),
    modifierStem: (word: string) => word,
  };
  return { foodMatchLanguages: { ...foodMatchLanguages, fr: fr as unknown as FoodLanguage } };
});

const food = (id: string, names: Record<string, [name: string, plural?: string, ...spellings: string[]]>) =>
  foodSchema.parse({ id, names: Object.fromEntries(Object.entries(names).map(([language, [name, plural = name, ...spellings]]) => [language, { name, plural, spellings }])), aisle: "produce" });

const onion = food("onion", { en: ["Onion", "Onions"], de: ["Zwiebel", "Zwiebeln"], fr: ["Oignon", "Oignons", "oignon jaune"] });
const garlic = food("garlic", { en: ["Garlic"], de: ["Knoblauch"] });
const quark = food("quark", { de: ["Quark"] });
const reblochon = food("reblochon", { fr: ["Reblochon"] });
const foods = [onion, garlic, quark, reblochon];

describe("a third food language", () => {
  it("is shown where a food has names in it; else the food shows its English name, else any it has", () => {
    expect(foodLanguageOf("fr-CA")).toBe("fr");
    expect(foods.map((each) => foodNameIn(each, "fr"))).toEqual(["Oignon", "Garlic", "Quark", "Reblochon"]);
    expect(foods.map((each) => foodNameIn(each, "de"))).toEqual(["Zwiebel", "Knoblauch", "Quark", "Reblochon"]);
    expect(foods.map(foodPictureName)).toEqual(["Onion", "Garlic", "Quark", "Reblochon"]);
    expect(mapNames(onion.names, ({ plural }) => plural)).toEqual({ en: "Onions", de: "Zwiebeln", fr: "Oignons" });
  });

  it("is matched by its own words and names, and last by the name shown in place of a missing one", () => {
    const matcher = createFoodMatcher(foods);
    expect(matcher.match("2 gros oignons émincé", "fr")).toEqual({ foodId: "onion", spelling: "Oignons", language: "fr" });
    // Another language than the recipe's still links, as between English and German
    expect(matcher.match("reblochon frais", "en")).toMatchObject({ foodId: "reblochon", language: "fr" });
    expect(matcher.match("Garlic", "fr")).toEqual({ foodId: "garlic", spelling: "Garlic", language: "en" });
    // "gousses" is a word of French only, "Garlic" the name shown there
    expect(matcher.match("garlic gousses", "fr")).toMatchObject({ foodId: "garlic" });
    expect(matcher.match("garlic gousses", "de")).toBeNull();
  });

  it("is searched, from any app language", () => {
    expect(searchFoods(foods, "oign", { language: "en" })).toEqual([{ food: onion, alsoKnownAs: "Oignon" }]);
    expect(searchFoods(foods, "oign", { language: "fr" })).toEqual([{ food: onion }]);
    expect(searchFoods(foods, "garl", { language: "fr" })).toEqual([{ food: garlic }]);
    expect(foldedFoodNames(reblochon)).toEqual(["reblochon"]);
  });

  it("is checked and saved like the others", () => {
    expect(foodListProblems([onion, food("shallot", { en: ["Shallot"], fr: ["Oignon"] })])).toEqual(["\"oignon\" (fr) is a name of onion and shallot"]);
    // The names' type knows only the real languages
    const names = { fr: { name: "Reblochon" }, en: { name: "" } } as unknown as FoodInput["names"];
    expect(foodInputSchema.parse({ names }).names).toEqual({ fr: { name: "Reblochon", plural: "Reblochon", spellings: [] } });
    expect(gramsOf(2, "Oignons", { ...onion, units: { piece: 110 } })).toBe(220);
  });

  it("names the lines of the shopping list", () => {
    const item = (id: string, name: string, linked: typeof onion) => ({ id, name, amount: 1, unit: "", checked: false, food: { id: linked.id, aisle: linked.aisle, names: linked.names } });
    const list = { recipes: [{ recipeTitle: "Soupe", amountMultiplier: 1, items: [item("a", "onion", onion), item("b", "garlic", garlic)] }], manual: [] } as unknown as Parameters<typeof mergeItems>[0];
    expect(linesByAisle(mergeItems(list, { language: "fr" }).lines).flatMap(({ lines }) => lines.map((line) => line.name))).toEqual(["Oignon", "Garlic"]);
  });
});

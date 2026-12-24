import type { Food } from "@risu/shared/foods/foodData";
import type { FoodRow } from "../../db/schema";
import { foodSchema } from "@risu/shared/foods/foodData";
import { coveredBy, sameFamily, stapleCovers } from "@risu/shared/foods/pantry";
import { describe, expect, it } from "bun:test";
import { readFoodsFile } from "./builtInFoods";
import { buildCatalog } from "./catalog";

const food = (id: string, en: string, de: string): Food => foodSchema.parse({ id, names: { en: { name: en, plural: `${en}s` }, de: { name: de, plural: de } } });
const builtIn = readFoodsFile(JSON.stringify({ version: 1, foods: [food("onion", "Onion", "Zwiebel"), food("leek", "Leek", "Lauch"), food("kale", "Kale", "Grünkohl")], aliases: { "old-onion": "onion" } }));
const row = (overrides: Partial<FoodRow>): FoodRow => ({ id: "x", kind: "builtIn", data: null, deleted: false, createdBy: null, createdAt: new Date(0), updatedAt: new Date(0), ...overrides });

describe("the food catalog", () => {
  it("is the built-in list when admins changed nothing", () => {
    const catalog = buildCatalog(builtIn, []);
    expect(catalog.foods.map((entry) => entry.id)).toEqual(["onion", "leek", "kale"]);
    expect(catalog.all.every((entry) => entry.status === "builtIn" && !entry.deleted)).toBe(true);
    expect(catalog.matcher.match("onions", "en")?.foodId).toBe("onion");
  });

  it("lays the admins' changes, deletions and own foods over it", () => {
    const catalog = buildCatalog(builtIn, [
      row({ id: "onion", data: food("onion", "Onion", "Zwiebel") }),
      row({ id: "leek", deleted: true }),
      row({ id: "ajvar-1a2b3c", kind: "own", data: food("ajvar-1a2b3c", "Ajvar", "Ajvar") }),
      row({ id: "kale", data: food("kale", "Curly kale", "Grünkohl"), deleted: true }),
    ]);
    expect(catalog.all.map((entry) => [entry.food.id, entry.status, entry.deleted])).toEqual([
      ["onion", "changed", false],
      ["leek", "builtIn", true],
      ["kale", "changed", true],
      ["ajvar-1a2b3c", "own", false],
    ]);
    expect(catalog.foods.map((entry) => entry.id)).toEqual(["onion", "ajvar-1a2b3c"]);
    expect(catalog.matcher.match("Leek", "en")).toBeNull();
    expect(catalog.matcher.match("Ajvar", "de")?.foodId).toBe("ajvar-1a2b3c");
  });

  it("gets a new version with every change", () => {
    const versions = new Set([
      buildCatalog(builtIn, []).version,
      buildCatalog(builtIn, [row({ id: "leek", deleted: true })]).version,
      buildCatalog(builtIn, [row({ id: "leek", data: food("leek", "Leek", "Porree") })]).version,
      buildCatalog(builtIn, [row({ id: "leek", data: food("leek", "Leeks", "Porree") })]).version,
    ]);
    expect(versions.size).toBe(4);
  });

  describe("families", () => {
    const sugars = readFoodsFile(JSON.stringify({
      version: 1,
      foods: [food("sugar", "Sugar", "Zucker"), { ...food("brown-sugar", "Brown sugar", "Brauner Zucker"), parent: "sugar" }, { ...food("dark-brown-sugar", "Dark brown sugar", "Dunkler brauner Zucker"), parent: "old-brown-sugar" }],
      aliases: { "old-brown-sugar": "brown-sugar" },
    }));

    it("gives each food its broader food by the id it has now, over three levels", () => {
      const catalog = buildCatalog(sugars, []);
      expect(catalog.parentOf("dark-brown-sugar")).toBe("brown-sugar");
      expect(catalog.parentOf("brown-sugar")).toBe("sugar");
      expect(catalog.parentOf("old-brown-sugar")).toBe("sugar");
      expect(catalog.parentOf("sugar")).toBeNull();
      expect(sameFamily("dark-brown-sugar", "sugar", catalog.parentOf)).toBe(true);
      expect(stapleCovers("sugar", ["dark-brown-sugar"], catalog.parentOf)).toBe(true);
      expect(stapleCovers("dark-brown-sugar", ["sugar"], catalog.parentOf)).toBe(false);
    });

    it("skips a deleted food in between, so the family holds", () => {
      const catalog = buildCatalog(sugars, [row({ id: "brown-sugar", deleted: true })]);
      expect(catalog.parentOf("dark-brown-sugar")).toBe("sugar");
      expect(catalog.parentOf("brown-sugar")).toBeNull();
      expect(sameFamily("dark-brown-sugar", "sugar", catalog.parentOf)).toBe(true);
      expect(coveredBy("dark-brown-sugar", ["sugar"], catalog.parentOf)).toBe(true);
      expect(stapleCovers("sugar", ["dark-brown-sugar"], catalog.parentOf)).toBe(true);
    });
  });

  it("points old ids of merged foods at the new one", () => {
    const catalog = buildCatalog(builtIn, []);
    expect(catalog.resolveId("old-onion")).toBe("onion");
    expect(catalog.resolveId("leek")).toBe("leek");
  });
});

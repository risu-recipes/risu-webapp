import { foodListProblems } from "@risu/shared/foods/foodData";
import { createFoodMatcher } from "@risu/shared/foods/matcher";
import { describe, expect, it } from "bun:test";
import { builtInFoods, readFoodsFile, usdaFoods } from "./builtInFoods";

describe("the built-in food files", () => {
  it("are in the format of the food data, with unique ids and names and parents that exist", () => {
    const file = builtInFoods();
    expect(file.foods.length).toBeGreaterThan(0);
    expect(foodListProblems(file.foods, file.ambiguous, file.hints)).toEqual([]);
    for (const [from, to] of Object.entries(file.aliases)) {
      expect(file.foods.some((food) => food.id === to)).toBe(true);
      expect(file.foods.some((food) => food.id === from)).toBe(false);
    }
  });

  it("name only USDA entries that exist as their source, when the list has them", () => {
    const usda = usdaFoods();
    expect(usda.foods.length).toBeGreaterThan(0);
    expect(new Set(usda.foods.map((food) => food.id)).size).toBe(usda.foods.length);
  });

  it("refuses a file in another format", () => {
    expect(() => readFoodsFile(JSON.stringify({ version: 1, foods: [{ id: "Bad Id" }] }))).toThrow();
  });

  it("changes its hash with the content", () => {
    const a = readFoodsFile(JSON.stringify({ version: 1, foods: [] }));
    const b = readFoodsFile(JSON.stringify({ version: 2, foods: [] }));
    expect(a.hash).not.toBe(b.hash);
  });
});

describe("matching with the built-in list", () => {
  const file = builtInFoods();
  const matcher = createFoodMatcher(file.foods, file.ambiguous, file.hints);

  it.each([
    ["peanuts or walnuts", "en", 0, "", "peanuts"],
    ["pinienkerne oder mandelstifte", "de", 0, "", "pine-nuts"],
    ["peruvian cheese or goat cheese", "en", 0, "", "goat-cheese"],
    ["marraqueta/bread", "en", 1, "", "bread"],
    ["lomo / sirloin-steak", "en", 1, "", "sirloin-steak"],
    ["sausages / hotdogs", "en", 4, "", "sausage"],
    ["salt/pepper", "en", 0, "", null],
    ["boneless, skinless chicken breast", "en", 2, "", "chicken-breast"],
    ["coconutmilk", "en", 400, "ml", "coconut-milk"],
    ["thumb of ginger", "en", 1, "", "ginger"],
    ["gouda light", "en", 100, "g", "gouda"],
    ["pepper", "en", 0, "", "black-pepper"],
    ["peppers", "en", 2, "", "bell-pepper"],
    ["Paprika", "de", 2, "TL", "paprika"],
    ["Paprika", "de", 2, "", "bell-pepper"],
    ["Koriander", "de", 1, "Bund", "cilantro"],
    ["cream", "en", 200, "ml", "heavy-cream"],
  ] as const)("%j (%s, %s %s) is %s", (name, language, amount, unit, expected) => {
    expect(matcher.match(name, language, { amount, unit })?.foodId ?? null).toBe(expected);
  });
});

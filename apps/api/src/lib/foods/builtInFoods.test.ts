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

  it("give every food nutrition, from USDA or typical label values, and zeros only to foods without energy", () => {
    const usda = new Map(usdaFoods().foods.map((food) => [food.id, food]));
    const noEnergy = ["bakers-ammonia", "citric-acid", "food-coloring", "msg", "potash", "soup-bones", "sweetener"];
    const zeros: string[] = [];
    for (const food of builtInFoods().foods) {
      expect([food.id, food.nutrition?.kcal ?? null]).not.toEqual([food.id, null]);
      if (food.nutrition?.kcal === 0 && food.nutrition.protein === 0 && food.nutrition.fat === 0 && food.nutrition.carbs === 0) zeros.push(food.id);
      const id = /^usda:(\d+)$/.exec(food.source ?? "")?.[1];
      if (id) expect([food.id, usda.has(Number(id))]).toEqual([food.id, true]);
      else expect([food.id, food.source]).toEqual([food.id, "typical label values"]);
    }
    // Water, salt and the like come from USDA with zeros too
    expect(zeros).toEqual(expect.arrayContaining(noEnergy));
    expect(zeros.filter((id) => !noEnergy.includes(id) && !builtInFoods().foods.find((food) => food.id === id)!.source?.startsWith("usda:"))).toEqual([]);
  });

  it("weigh dried spices, fresh herbs and seasoning packets", () => {
    const byId = new Map(builtInFoods().foods.map((food) => [food.id, food]));
    expect(byId.get("paprika")?.density).toBeGreaterThan(0);
    expect(byId.get("garam-masala")?.density).toBe(0.5);
    expect(byId.get("parsley")?.density).toBe(0.15);
    expect(byId.get("taco-seasoning")?.units.pack).toBe(30);
    for (const food of byId.values()) {
      if (food.aisle === "spices" && !food.units.piece) expect([food.id, food.density === null]).toEqual([food.id, false]);
    }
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
    ["mozarella cheese grated", "en", 100, "g", "mozzarella"],
    ["Salmonfilet", "en", 200, "g", "salmon"],
    ["Jogurth", "en", 500, "g", "yogurt"],
  ] as const)("%j (%s, %s %s) is %s", (name, language, amount, unit, expected) => {
    expect(matcher.match(name, language, { amount, unit })?.foodId ?? null).toBe(expected);
  });
});

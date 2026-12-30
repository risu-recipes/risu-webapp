import type { FoodContent } from "@risu/shared/foods/contents";
import { animalContents, sortContents } from "@risu/shared/foods/contents";
import { foodListProblems } from "@risu/shared/foods/foodData";
import { createFoodMatcher } from "@risu/shared/foods/matcher";
import { describe, expect, it } from "bun:test";
import { builtInFoods, readFoodsFile, usdaFoods } from "./builtInFoods";
import { buildCatalog } from "./catalog";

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

describe("what the built-in foods contain", () => {
  const { foods, containsOf } = buildCatalog(builtInFoods(), []);
  const idsWithout = (picked: typeof foods, ...contents: FoodContent[]) => picked.filter((food) => !contents.some((content) => containsOf(food.id)?.includes(content))).map((food) => food.id);
  const inAisle = (aisle: string) => foods.filter((food) => food.aisle === aisle);
  /** By the name alone: each English name and spelling that ends in one of the words, or is one */
  const named = (...words: string[]) => foods.filter((food) => [food.names.en!.name, ...food.names.en!.spellings].some((name) => words.some((word) => ` ${name.toLowerCase()}`.endsWith(` ${word}`))));

  it("is known for every food, each content once and in one order", () => {
    expect(foods.filter((food) => containsOf(food.id) === null).map((food) => food.id)).toEqual([]);
    for (const { id, contains } of foods) {
      if (contains) expect([id, contains]).toEqual([id, sortContents(contains)]);
    }
  });

  it("is only said again where it differs from the food's parent", () => {
    expect(foods.filter((food) => food.parent && food.contains && food.contains.join() === containsOf(food.parent)?.join()).map((food) => food.id)).toEqual([]);
  });

  it("fits the aisle", () => {
    expect(idsWithout(inAisle("meat"), "meat")).toEqual([]);
    expect(idsWithout(inAisle("fish"), "fish", "crustaceans", "molluscs")).toEqual([]);
    expect(idsWithout(inAisle("bakery"), "gluten").sort()).toEqual(["corn-tortilla", "taco-shells"]);
    const plants = [...inAisle("produce"), ...inAisle("spices")].filter((food) => food.id !== "furikake");
    expect(idsWithout(plants, ...animalContents).length).toBe(plants.length);
  });

  it("fits the name", () => {
    expect(idsWithout(named("cheese", "yogurt", "cream"), "milk").sort()).toEqual(["balsamic-glaze", "coconut-cream", "coconut-yogurt", "plant-cream"]);
    expect(idsWithout(named("flour", "bread", "pasta", "noodles"), "gluten").sort()).toEqual([
      "buckwheat-flour",
      "chickpea-flour",
      "coconut-flour",
      "glass-noodles",
      "gluten-free-flour",
      "glutinous-rice-flour",
      "ground-almonds",
      "ground-hazelnuts",
      "masa-harina",
      "precooked-corn-flour",
      "rice-flour",
      "rice-noodles",
      "tapioca",
    ]);
    expect(idsWithout(named("soy sauce", "tofu", "soybeans", "soy milk"), "soy")).toEqual([]);
    expect(idsWithout(named("mustard", "mayonnaise"), "mustard")).toEqual([]);
    expect(idsWithout(named("wine"), "sulphites").sort()).toEqual(["mirin", "sake", "shaoxing-wine"]);
    expect(idsWithout(named("sausage", "ham", "bacon", "beef", "pork", "chicken", "chicken stock"), "meat")).toEqual([]);
  });

  it.each([
    ["soy-sauce", ["gluten", "soy"]],
    ["tamari", ["soy"]],
    ["worcestershire-sauce", ["gluten", "fish"]],
    ["gelatin", ["otherAnimal"]],
    ["rice-noodles", []],
    ["oat-milk", ["gluten"]],
    ["pesto", ["nuts", "milk"]],
    ["red-onion", []],
    ["creamed-horseradish", ["sulphites", "milk"]],
    ["mayonnaise", ["mustard", "egg"]],
  ] as [string, FoodContent[]][])("of %s is %j", (id, expected) => {
    expect(containsOf(id)).toEqual(expected);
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

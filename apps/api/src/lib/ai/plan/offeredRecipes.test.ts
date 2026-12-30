import type { Candidate } from "../../mealPlan/planFill";
import type { RecipeText } from "./offeredRecipes";
import { describe, expect, it } from "bun:test";
import { maxOffered, offeredRecipes } from "./offeredRecipes";

const candidate = (id: string, isUnsaved = false): Candidate => ({ id, isUnsaved, totalMinutes: 20, difficulty: 1, categoryIds: new Set(), labelsByUser: new Map(), lastCookedOn: null, contents: new Set() });
const many = (prefix: string, count: number, isUnsaved = false) => Array.from({ length: count }, (_, index) => candidate(`${prefix}${index}`, isUnsaved));
const texts = (entries: Record<string, RecipeText> = {}) => new Map(Object.entries(entries));
const offer = (pools: Candidate[][], more: Partial<Parameters<typeof offeredRecipes>[0]> = {}) => offeredRecipes({ pools, texts: texts(), wishes: "", current: new Set(), planned: [], seed: "s", ...more }).map(({ id }) => id);

describe("offeredRecipes", () => {
  it("offers everything of a small library once", () => {
    const own = many("own", 3);
    expect(offer([own, own.slice(1)]).sort()).toEqual(["own0", "own1", "own2"]);
  });

  it("gives saved recipes, Discover and each group of meals their share", () => {
    const [dinner, discover, breakfast] = [many("own", 400), many("new", 2000, true), many("breakfast", 5)];
    const offered = offer([[...dinner, ...discover], breakfast]);
    expect(offered).toHaveLength(maxOffered);
    expect(offered.filter((id) => id.startsWith("breakfast"))).toHaveLength(5);
    expect(offered.filter((id) => id.startsWith("own")).length).toBeGreaterThan(100);
    expect(offered.filter((id) => id.startsWith("new")).length).toBeGreaterThan(100);
  });

  it("starts with the last suggestion, then what the wishes name", () => {
    const own = many("own", 400);
    const named = { own7: { title: "Omelette", ingredients: ["Baby spinach"] }, own8: { title: "Reispfanne", ingredients: [] }, own9: { title: "Tomato soup", ingredients: [] } };
    expect(offer([own], { texts: texts(named), wishes: "Quick, and use up the spinach and tomatoes", current: new Set(["own300"]) }).slice(0, 3).sort()).toEqual(["own300", "own7", "own9"]);
    expect(offer([own], { texts: texts(named), wishes: "etwas mit ei" })[0]).not.toBe("own8");
  });

  it("heeds the latest words of a very long talk only", () => {
    const own = many("own", 400);
    const named = { own7: { title: "Omelette", ingredients: ["Baby spinach"] }, own9: { title: "Tomato soup", ingredients: [] } };
    const filler = Array.from({ length: 300 }, (_, index) => `x${index}y`).join(" ");
    expect(offer([own], { texts: texts(named), wishes: `spinach ${filler} tomatoes` })).toEqual(offer([own], { texts: texts(named), wishes: "tomatoes" }));
  });
});

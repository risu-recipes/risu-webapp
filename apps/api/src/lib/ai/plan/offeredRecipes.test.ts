import type { Candidate } from "../../mealPlan/planFill";
import type { RecipeText } from "./offeredRecipes";
import { describe, expect, it } from "bun:test";
import { createRandom } from "../../../test/random";
import { maxOffered, offeredRecipes } from "./offeredRecipes";

const candidate = (id: string, more: Partial<Candidate> = {}): Candidate => ({ id, totalMinutes: 20, difficulty: 1, categoryIds: new Set(), labelsByUser: new Map(), lastCookedOn: null, contents: new Set(), ...more });
const many = (prefix: string, count: number, more: Partial<Candidate> = {}) => Array.from({ length: count }, (_, index) => candidate(`${prefix}${index}`, more));
const texts = (entries: Record<string, RecipeText> = {}) => new Map(Object.entries(entries));
const offer = (pools: Candidate[][], more: Partial<Parameters<typeof offeredRecipes>[0]> = {}) => offeredRecipes({ pools, texts: texts(), wishes: "", current: new Set(), random: createRandom(1), ...more }).map(({ id }) => id);

describe("offeredRecipes", () => {
  it("offers everything of a small library once", () => {
    const own = many("own", 3);
    expect(offer([own, own.slice(1)]).sort()).toEqual(["own0", "own1", "own2"]);
  });

  it("gives each group of meals its share", () => {
    const offered = offer([many("dinner", 400), many("breakfast", 5)]);
    expect(offered).toHaveLength(maxOffered);
    expect(offered.filter((id) => id.startsWith("breakfast"))).toHaveLength(5);
  });

  it("gives every recipe the same chance, saved or from Discover, cooked lately or never", () => {
    const pool = [...many("cooked", 500, { lastCookedOn: "2026-01-01" }), ...many("new", 1500, { isUnsaved: true })];
    const offered = offer([pool]);
    const cooked = offered.filter((id) => id.startsWith("cooked")).length;
    // A quarter of 250, give or take
    expect(cooked).toBeGreaterThan(40);
    expect(cooked).toBeLessThan(85);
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

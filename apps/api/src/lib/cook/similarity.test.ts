import type { ComparedRecipe } from "./similarity";
import { describe, expect, it } from "bun:test";
import { createRandom } from "../mealPlan/random";
import { rankSimilar, similarThreshold } from "./similarity";

const parents: Record<string, string> = { "red-onion": "onion", "white-onion": "onion", "egg-noodles": "noodles", "ramen-noodles": "noodles" };
const parentOf = (id: string) => parents[id] ?? null;

const recipe = (id: string, foods: string[], patch: Partial<ComparedRecipe> = {}): ComparedRecipe => ({ id, title: id, foods, categoryIds: [], totalTime: 0, ...patch });
const ids = (found: { id: string }[]) => found.map(({ id }) => id);

/** Recipes that make onions and garlic common, and have nothing else to do with the ones compared */
const crowd = Array.from({ length: 40 }, (_, index) => recipe(`crowd-${index}`, ["onion", "garlic", `a-${index}`, `b-${index}`, `c-${index}`]));

const noodles = recipe("noodles", ["miso", "noodles", "pork", "onion", "garlic"], { totalTime: 1200 });

describe("how similar recipes are", () => {
  it("puts the ones sharing the most first and names what they share, the rarest first", () => {
    const found = rankSimilar([noodles], [...crowd, recipe("stew", ["noodles", "pork", "beans"]), recipe("ramen", ["miso", "noodles", "pork", "egg", "garlic"])], parentOf);
    expect(ids(found)).toEqual(["ramen", "stew"]);
    expect(found[0].shares).toEqual(["miso", "noodles", "pork", "garlic"]);
    expect(found[0].score).toBeGreaterThan(found[1].score);
  });

  it("does not take onions and garlic for a likeness, even at the same time and in a broad category", () => {
    const others = [...crowd, recipe("stew", ["onion", "garlic", "beef", "carrot"])].map((other) => ({ ...other, totalTime: 1200, categoryIds: ["dinner"] }));
    expect(rankSimilar([{ ...noodles, categoryIds: ["dinner"] }], others, parentOf)).toEqual([]);
  });

  it("weighs a shared rare food more than a shared common one", () => {
    const [rare, common] = [recipe("rare", ["miso", "rice", "egg"]), recipe("common", ["onion", "rice", "egg"])];
    const found = rankSimilar([recipe("pick", ["miso", "onion", "rice"])], [...crowd, common, rare], parentOf);
    expect(ids(found)).toEqual(["rare", "common"]);
  });

  it("lets a food stand for its kinds, both ways, but not for a sister", () => {
    const others = (food: string) => [recipe("other", ["miso", food]), ...crowd];
    const shares = (own: string, food: string) => rankSimilar([recipe("pick", ["miso", own])], others(food), parentOf)[0].shares;
    expect(shares("noodles", "egg-noodles")).toContain("egg-noodles");
    expect(shares("egg-noodles", "noodles")).toContain("noodles");
    expect(shares("egg-noodles", "ramen-noodles")).toEqual(["miso"]);
  });

  it("names only one of two shared foods when one is a kind of the other, and goes on with the next", () => {
    const own = ["miso", "onion", "red-onion", "tofu", "rice", "kimchi"];
    const [found] = rankSimilar([recipe("pick", own)], [recipe("other", own), ...crowd], parentOf);
    expect([...found.shares].sort()).toEqual(["kimchi", "miso", "rice", "tofu"]);
    const [short] = rankSimilar([recipe("pick", ["miso", "onion", "red-onion", "white-onion"])], [recipe("other", ["miso", "onion", "red-onion"]), ...crowd], parentOf);
    expect(short.shares).toEqual(["miso", "onion"]);
  });

  it("scores a recipe the same when only some may be listed", () => {
    const others = [recipe("mine", ["egg", "onion"]), recipe("ramen", ["miso", "egg", "onion"]), ...crowd];
    const pick = [recipe("pick", ["egg", "onion", "miso"])];
    const all = rankSimilar(pick, others, parentOf);
    expect(rankSimilar(pick, others, parentOf, new Set(["mine"]))).toEqual(all.filter(({ id }) => id === "mine"));
    expect(all.map(({ id }) => id)).toContain("mine");
  });

  it("lists a recipe of the same rare category and about the same time without a shared food, and names none", () => {
    const soup = { categoryIds: ["soup"], totalTime: 1800 };
    const others = [...crowd, recipe("quick", ["leek"], soup), recipe("slow", ["beans"], { ...soup, totalTime: 7200 }), recipe("no time", ["peas"], { ...soup, totalTime: 0 })];
    expect(rankSimilar([recipe("pick", ["tomato"], soup)], others, parentOf)).toEqual([{ id: "quick", score: expect.any(Number), shares: [] }]);
  });

  it("takes the best match of several picked recipes, and a little more for being like both", () => {
    const other = recipe("other", ["miso", "noodles", "tofu"]);
    const alone = rankSimilar([recipe("a", ["miso", "noodles"])], [other, ...crowd], parentOf)[0].score;
    const unrelated = rankSimilar([recipe("a", ["miso", "noodles"]), recipe("b", ["plums", "oats"])], [other, ...crowd], parentOf)[0].score;
    const both = rankSimilar([recipe("a", ["miso", "noodles"]), recipe("b", ["tofu", "noodles"])], [other, ...crowd], parentOf)[0].score;
    expect(unrelated).toBeCloseTo(alone, 1);
    expect(both).toBeGreaterThan(alone);
    expect(both - alone).toBeLessThanOrEqual(0.1);
  });

  it("is not fooled by recipes of which only a common food is known", () => {
    expect(rankSimilar([recipe("pick", ["onion"])], [recipe("other", ["onion"]), ...crowd], parentOf)).toEqual([]);
  });

  it("works in a library of two, and with nothing to compare", () => {
    expect(ids(rankSimilar([recipe("a", ["miso", "noodles"])], [recipe("b", ["miso", "noodles"])], parentOf))).toEqual(["b"]);
    expect(rankSimilar([recipe("a", ["miso"])], [], parentOf)).toEqual([]);
    expect(rankSimilar([recipe("a", [])], [recipe("b", [])], parentOf)).toEqual([]);
  });

  it("sorts the same score by title, and lists nothing under the threshold", () => {
    const found = rankSimilar([noodles], [recipe("2", noodles.foods as string[], { title: "B" }), recipe("1", noodles.foods as string[], { title: "C" }), recipe("3", noodles.foods as string[], { title: "A" }), ...crowd], parentOf);
    expect(ids(found)).toEqual(["3", "2", "1"]);
    expect(found.every(({ score }) => score >= similarThreshold)).toBe(true);
  });

  // The limit is far above what it takes, as the machine may be busy
  it("stays fast for 2000 recipes and 20 picked ones", () => {
    const random = createRandom(7);
    const pick = (count: number) => Math.floor(random() * count);
    const family = new Map(Array.from({ length: 900 }, (_, index) => [`food-${index + 100}`, `food-${pick(100)}`]));
    const many = Array.from({ length: 2000 }, (_, index) => recipe(`r-${index}`, [...new Set(Array.from({ length: 10 }, () => `food-${pick(1000)}`))], { categoryIds: [`c-${pick(8)}`], totalTime: 600 * (1 + pick(12)) }));
    const started = performance.now();
    rankSimilar(many.slice(0, 20), many.slice(20), (id) => family.get(id) ?? null);
    expect(performance.now() - started).toBeLessThan(3000);
  });
});

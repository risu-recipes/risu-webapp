import type { Candidate, FillRule, FillUseUp } from "./planFill";
import process from "node:process";
import { describe, expect, it } from "bun:test";
import { createRandom } from "../../test/random";
import { longestUnusedFirst, matchesRule, pickForSlot, planFill, plannedDatesOf, preferUsingUp, slotPool, takenKey } from "./planFill";

const candidate = (id: string, overrides: Partial<Candidate> = {}): Candidate => ({ id, totalMinutes: 20, difficulty: 1, categoryIds: new Set(), labelsByUser: new Map(), lastCookedOn: null, contents: new Set(), ...overrides });

const rule = (overrides: Partial<FillRule> = {}): FillRule => ({
  id: "r1",
  name: "Dinner",
  slotIds: ["dinner"],
  weekdays: [1, 2, 3, 4, 5, 6, 7],
  categoryIds: [],
  labelId: null,
  labelScope: "household",
  createdBy: "anna",
  maxTotalMinutes: null,
  maxDifficulty: null,
  noRepeatDays: null,
  notCookedDays: null,
  leavesOut: [],
  includeDiscover: false,
  matchNothing: false,
  ...overrides,
});

// 2026-12-14 is a Monday
const monday = "2026-12-14";

describe("slotPool", () => {
  it("holds what any rule of the slot and weekday allows, each recipe once, without the excluded one", () => {
    const rules = [rule({ id: "soup", categoryIds: ["soup"] }), rule({ id: "quick", maxTotalMinutes: 30 }), rule({ id: "lunch", slotIds: ["lunch"] }), rule({ id: "sunday", weekdays: [7] })];
    const candidates = [candidate("a", { categoryIds: new Set(["soup"]) }), candidate("b"), candidate("c", { totalMinutes: 90 }), candidate("d")];
    const pool = slotPool({ rules, slotId: "dinner", date: monday, candidates, planned: [], exclude: "d" });
    expect(pool.map((entry) => [entry.recipeId, entry.rule.id])).toEqual([["a", "soup"], ["b", "quick"]]);
    expect(slotPool({ rules: rules.slice(2), slotId: "dinner", date: monday, candidates, planned: [] })).toEqual([]);
  });
});

describe("longestUnusedFirst", () => {
  it("puts unused recipes first, then the ones cooked or planned longest ago, and what is planned ahead last", () => {
    const candidates = [candidate("ahead"), candidate("cooked", { lastCookedOn: "2026-12-01" }), candidate("long ago", { lastCookedOn: "2026-06-01" }), candidate("never"), candidate("both", { lastCookedOn: "2026-06-02" })];
    const planned = [{ recipeId: "ahead", date: "2026-12-20" }, { recipeId: "both", date: "2026-12-10" }, { recipeId: "both", date: "2026-11-01" }];
    expect(longestUnusedFirst(candidates, planned, "x").map((entry) => entry.id)).toEqual(["never", "long ago", "cooked", "both", "ahead"]);
  });

  it("mixes ties the same way for a slot and differently for others", () => {
    const candidates = Array.from({ length: 30 }, (_, index) => candidate(`r${index}`));
    const order = (seed: string) => longestUnusedFirst(candidates, [], seed).map((entry) => entry.id);
    expect(order("mon")).toEqual(order("mon"));
    const firsts = new Set(["mon", "tue", "wed", "thu"].flatMap((seed) => order(seed).slice(0, 5)));
    expect(firsts.size).toBeGreaterThan(8);
  });
});

describe("matchesRule", () => {
  it("matches any recipe when there are no filters", () => {
    expect(matchesRule(rule(), candidate("a"), monday)).toBe(true);
  });

  it("needs one of the categories", () => {
    const r = rule({ categoryIds: ["soup", "pasta"] });
    expect(matchesRule(r, candidate("a", { categoryIds: new Set(["pasta"]) }), monday)).toBe(true);
    expect(matchesRule(r, candidate("b", { categoryIds: new Set(["cake"]) }), monday)).toBe(false);
    expect(matchesRule(r, candidate("c"), monday)).toBe(false);
  });

  it("counts anyone's labels for the household scope and only the creator's for mine", () => {
    const labelled = candidate("a", { labelsByUser: new Map([["ben", new Set(["toTry"])]]) });
    expect(matchesRule(rule({ labelId: "toTry" }), labelled, monday)).toBe(true);
    expect(matchesRule(rule({ labelId: "toTry", labelScope: "mine" }), labelled, monday)).toBe(false);
    expect(matchesRule(rule({ labelId: "toTry", labelScope: "mine", createdBy: "ben" }), labelled, monday)).toBe(true);
    expect(matchesRule(rule({ labelId: "toTry", labelScope: "mine", createdBy: null }), labelled, monday)).toBe(false);
  });

  it("limits time and difficulty", () => {
    expect(matchesRule(rule({ maxTotalMinutes: 30 }), candidate("a", { totalMinutes: 30 }), monday)).toBe(true);
    expect(matchesRule(rule({ maxTotalMinutes: 30 }), candidate("a", { totalMinutes: 31 }), monday)).toBe(false);
    expect(matchesRule(rule({ maxDifficulty: 2 }), candidate("a", { difficulty: 3 }), monday)).toBe(false);
    // Unset (0) is unknown: not quick, not easy
    expect(matchesRule(rule({ maxDifficulty: 2 }), candidate("a", { difficulty: 0 }), monday)).toBe(false);
    expect(matchesRule(rule({ maxTotalMinutes: 30 }), candidate("a", { totalMinutes: 0 }), monday)).toBe(false);
    expect(matchesRule(rule(), candidate("a", { totalMinutes: 0, difficulty: 0 }), monday)).toBe(true);
  });

  it("skips recipes with any of the contents left out", () => {
    const pancakes = candidate("pancakes", { contents: new Set(["milk", "egg"]) });
    expect(matchesRule(rule({ leavesOut: ["nuts", "egg"] }), pancakes, monday)).toBe(false);
    expect(matchesRule(rule({ leavesOut: ["nuts"] }), pancakes, monday)).toBe(true);
    expect(matchesRule(rule({ leavesOut: ["nuts", "egg"] }), candidate("unknown"), monday)).toBe(true);
  });

  it("skips recipes cooked within the last N days", () => {
    const r = rule({ notCookedDays: 30 });
    expect(matchesRule(r, candidate("a", { lastCookedOn: "2026-11-20" }), monday)).toBe(false);
    expect(matchesRule(r, candidate("a", { lastCookedOn: "2026-11-14" }), monday)).toBe(true);
    expect(matchesRule(r, candidate("a"), monday)).toBe(true);
  });

  it("skips recipes planned within N days before or after", () => {
    const r = rule({ noRepeatDays: 3 });
    expect(matchesRule(r, candidate("a"), monday, plannedDatesOf([{ date: "2026-12-12", recipeId: "a" }]))).toBe(false);
    expect(matchesRule(r, candidate("a"), monday, plannedDatesOf([{ date: "2026-12-16", recipeId: "a" }]))).toBe(false);
    expect(matchesRule(r, candidate("a"), monday, plannedDatesOf([{ date: "2026-12-17", recipeId: "a" }]))).toBe(true);
    expect(matchesRule(r, candidate("a"), monday, plannedDatesOf([{ date: monday, recipeId: "b" }]))).toBe(true);
  });

  it("matches nothing for a rule that lost its categories", () => {
    expect(matchesRule(rule({ matchNothing: true }), candidate("a"), monday)).toBe(false);
  });
});

describe("pickForSlot", () => {
  const candidates = [candidate("a", { categoryIds: new Set(["soup"]) }), candidate("b", { categoryIds: new Set(["pasta"]) })];
  const args = { slotId: "dinner", date: monday, candidates, planned: [], random: createRandom(1) };

  it("pools the matches of all rules for the slot", () => {
    const rules = [rule({ id: "soup", categoryIds: ["soup"] }), rule({ id: "pasta", categoryIds: ["pasta"] })];
    const picked = new Set(Array.from({ length: 30 }, (_, index) => pickForSlot({ ...args, rules, random: createRandom(index) })?.recipeId));
    expect(picked).toEqual(new Set(["a", "b"]));
  });

  it("ignores rules for other slots and weekdays", () => {
    expect(pickForSlot({ ...args, rules: [rule({ slotIds: ["lunch"] })] })).toBeNull();
    expect(pickForSlot({ ...args, rules: [rule({ weekdays: [2] })] })).toBeNull();
  });

  it("returns null when nothing matches and can leave one recipe out", () => {
    expect(pickForSlot({ ...args, rules: [rule({ categoryIds: ["cake"] })] })).toBeNull();
    expect(pickForSlot({ ...args, rules: [rule()], exclude: "a", random: createRandom(5) })?.recipeId).toBe("b");
  });

  it("names the first rule that matched the recipe", () => {
    const pick = pickForSlot({ ...args, candidates: [candidate("a")], rules: [rule({ id: "first" }), rule({ id: "second" })] });
    expect(pick?.rule.id).toBe("first");
  });
});

describe("planFill", () => {
  const dates = ["2026-12-14", "2026-12-15", "2026-12-16"];
  const base = { dates, slotIds: ["lunch", "dinner"], rules: [rule()], taken: new Set<string>(), planned: [], candidates: ["a", "b", "c", "d"].map((id) => candidate(id)) };

  it("fills only the slots the rules apply to", () => {
    const placements = planFill({ ...base, random: createRandom(1) });
    expect(placements.map((p) => `${p.date}|${p.slotId}`)).toEqual(dates.map((date) => `${date}|dinner`));
    expect(placements.every((p) => p.ruleId === "r1" && p.ruleName === "Dinner")).toBe(true);
  });

  it("is deterministic for a seed", () => {
    expect(planFill({ ...base, random: createRandom(42) })).toEqual(planFill({ ...base, random: createRandom(42) }));
  });

  it("never touches taken slots (manual, filled or emptied)", () => {
    const taken = new Set([takenKey("2026-12-14", "dinner"), takenKey("2026-12-16", "dinner")]);
    const placements = planFill({ ...base, taken, random: createRandom(1) });
    expect(placements.map((p) => p.date)).toEqual(["2026-12-15"]);
  });

  it("is idempotent: a second run on the result places nothing", () => {
    const first = planFill({ ...base, random: createRandom(7) });
    const taken = new Set(first.map((p) => takenKey(p.date, p.slotId)));
    expect(planFill({ ...base, taken, planned: first, random: createRandom(8) })).toEqual([]);
  });

  it("honours no-repeat across the days it fills", () => {
    const placements = planFill({ ...base, rules: [rule({ noRepeatDays: 7 })], candidates: base.candidates.slice(0, 3), random: createRandom(3) });
    expect(new Set(placements.map((p) => p.recipeId)).size).toBe(3);
    const short = planFill({ ...base, rules: [rule({ noRepeatDays: 7 })], candidates: base.candidates.slice(0, 2), random: createRandom(3) });
    expect(short).toHaveLength(2);
  });

  it("respects existing plan entries for no-repeat", () => {
    const placements = planFill({ ...base, rules: [rule({ noRepeatDays: 7 })], candidates: [candidate("a"), candidate("b")], planned: [{ date: "2026-12-13", recipeId: "a" }], random: createRandom(9) });
    // "a" is out because of the entry on the 13th, "b" after its own first placement
    expect(placements.map((p) => p.recipeId)).toEqual(["b"]);
  });
});

describe("using up ingredients", () => {
  const foodsOf: Record<string, string[]> = { cream: ["heavy-cream", "parsley"], pasta: ["heavy-cream", "mushroom"], risotto: ["mushroom", "rice"], salad: ["tomato"], gratin: ["heavy-cream", "leek", "potato"] };
  const keeps: Record<string, number> = { "heavy-cream": 7, "parsley": 7, "mushroom": 5, "rice": 730, "tomato": 7, "leek": 14, "potato": 30 };
  const useUp: FillUseUp = { today: monday, foodsOf: (id) => foodsOf[id] ?? [], foods: { keepsDaysOf: (id) => keeps[id], parentOf: () => null, staples: [] } };
  const pool = ["pasta", "risotto", "salad", "gratin"].map((recipeId) => ({ recipeId }));

  it("narrows the pool to the best use of the days before, fewer to buy breaking ties", () => {
    expect(preferUsingUp(pool, "2026-12-15", [{ date: monday, recipeId: "cream" }], useUp)).toEqual([{ recipeId: "pasta" }]);
  });

  it("keeps the whole pool when nothing is fresh or nothing shares", () => {
    expect(preferUsingUp(pool, "2026-12-15", [], useUp)).toBe(pool);
    expect(preferUsingUp([{ recipeId: "salad" }], "2026-12-15", [{ date: monday, recipeId: "cream" }], useUp)).toEqual([{ recipeId: "salad" }]);
    // A day before today does not count
    expect(preferUsingUp(pool, "2026-12-15", [{ date: "2026-12-13", recipeId: "cream" }], useUp)).toBe(pool);
  });

  it("does not prefer a recipe already planned, so without no-repeat it does not fill every day with the same one", () => {
    const dates = ["2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18", "2026-12-19"];
    const placements = planFill({ dates, slotIds: ["lunch", "dinner"], rules: [rule({ slotIds: ["lunch", "dinner"], noRepeatDays: null })], taken: new Set(), planned: [{ date: monday, recipeId: "cream" }], candidates: ["cream", ...pool.map(({ recipeId }) => recipeId)].map((id) => candidate(id)), random: createRandom(3), useUp });
    const picks = placements.map((placement) => placement.recipeId);
    // Sharing recipes first, each once; then random
    expect(picks.slice(0, 3).sort()).toEqual(["gratin", "pasta", "risotto"]);
  });

  it("gives no preference to a recipe planned in another slot of the same day", () => {
    expect(preferUsingUp([{ recipeId: "pasta" }, { recipeId: "gratin" }], "2026-12-15", [{ date: monday, recipeId: "cream" }, { date: "2026-12-15", recipeId: "pasta" }], useUp)).toEqual([{ recipeId: "gratin" }]);
  });

  it("lets later slots of a fill see the earlier picks", () => {
    const placements = planFill({ dates: ["2026-12-15", "2026-12-16"], slotIds: ["dinner"], rules: [rule({ noRepeatDays: 7 })], taken: new Set([takenKey(monday, "dinner")]), planned: [{ date: monday, recipeId: "cream" }], candidates: pool.map(({ recipeId }) => candidate(recipeId)), random: createRandom(7), useUp });
    expect(placements.map((placement) => placement.recipeId)).toEqual(["pasta", "risotto"]);
  });

  it("stays fast for a big library: 2000 recipes over 7 days of 3 slots", () => {
    const random = createRandom(11);
    const pick = (count: number) => Math.floor(random() * count);
    // 1000 foods in families up to three levels deep, most keeping a few days, some long or for no known time
    const foodIds = Array.from({ length: 1000 }, (_, index) => `food-${index}`);
    const parents = new Map(foodIds.slice(100).map((id) => [id, foodIds[pick(foodIds.indexOf(id) < 400 ? 100 : 400)]]));
    const keepsDays = new Map(foodIds.map((id) => [id, random() < 0.05 ? null : random() < 0.3 ? 365 : 2 + pick(14)]));
    const recipeFoods = new Map(Array.from({ length: 2000 }, (_, index) => [`recipe-${index}`, Array.from({ length: 10 }, () => foodIds[pick(1000)])]));
    const parentOf = (id: string) => parents.get(id) ?? null;
    const big: FillUseUp = { today: monday, foodsOf: (id) => recipeFoods.get(id) ?? [], foods: { keepsDaysOf: (id) => keepsDays.get(id), parentOf, staples: foodIds.filter((_, index) => index % 5 === 0) } };
    const dates = Array.from({ length: 7 }, (_, index) => `2026-12-${14 + index}`);
    // CPU time, so a busy machine does not fail this
    const started = process.cpuUsage();
    const placements = planFill({ dates, slotIds: ["breakfast", "lunch", "dinner"], rules: [rule({ slotIds: ["breakfast", "lunch", "dinner"], noRepeatDays: 14 })], taken: new Set(), planned: [], candidates: [...recipeFoods.keys()].map((id) => candidate(id)), random: createRandom(5), useUp: big });
    const { user, system } = process.cpuUsage(started);
    expect(placements).toHaveLength(21);
    // Usually about 170 ms; the limit catches a fill that got many times slower
    expect((user + system) / 1000).toBeLessThan(1000);
  });
});

describe("recipes from Discover", () => {
  const unsaved = Array.from({ length: 99 }, (_, index) => candidate(`k/${index}`, { isUnsaved: true }));

  it("only match a rule that includes them", () => {
    expect(matchesRule(rule(), unsaved[0]!, monday)).toBe(false);
    expect(matchesRule(rule({ includeDiscover: true }), unsaved[0]!, monday)).toBe(true);
  });

  it("have the same chance as saved ones", () => {
    const random = createRandom(1);
    const candidates = [candidate("saved"), candidate("k/1", { isUnsaved: true }), candidate("k/2", { isUnsaved: true }), candidate("k/3", { isUnsaved: true })];
    const picks = Array.from({ length: 1000 }, () => pickForSlot({ rules: [rule({ includeDiscover: true })], slotId: "dinner", date: monday, candidates, planned: [], random })!.recipeId);
    for (const { id } of candidates) {
      const share = picks.filter((pick) => pick === id).length / picks.length;
      expect(share).toBeGreaterThan(0.2);
      expect(share).toBeLessThan(0.3);
    }
  });

  it("count as planned when their copy is, and the other way round", () => {
    const copy = candidate("copy", { original: "k/1" });
    const planned = plannedDatesOf([{ date: monday, recipeId: "k/1" }]);
    expect(matchesRule(rule({ noRepeatDays: 7 }), copy, "2026-12-15", planned)).toBe(false);
    const plannedCopy = plannedDatesOf([{ date: monday, recipeId: "copy", original: "k/1" }]);
    expect(matchesRule(rule({ noRepeatDays: 7, includeDiscover: true }), unsaved[1]!, "2026-12-15", plannedCopy)).toBe(false);
  });
});

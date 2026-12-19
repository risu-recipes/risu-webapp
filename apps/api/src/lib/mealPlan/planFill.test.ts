import type { Candidate, FillRule } from "./planFill";
import { describe, expect, it } from "bun:test";
import { matchesRule, pickForSlot, planFill, takenKey } from "./planFill";
import { createRandom } from "./random";

const candidate = (id: string, overrides: Partial<Candidate> = {}): Candidate => ({ id, totalMinutes: 20, difficulty: 1, categoryIds: new Set(), labelsByUser: new Map(), lastCookedOn: null, ...overrides });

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
  matchNothing: false,
  ...overrides,
});

// 2026-12-14 is a Monday
const monday = "2026-12-14";

describe("matchesRule", () => {
  it("matches any recipe when there are no filters", () => {
    expect(matchesRule(rule(), candidate("a"), monday, [])).toBe(true);
  });

  it("needs one of the categories", () => {
    const r = rule({ categoryIds: ["soup", "pasta"] });
    expect(matchesRule(r, candidate("a", { categoryIds: new Set(["pasta"]) }), monday, [])).toBe(true);
    expect(matchesRule(r, candidate("b", { categoryIds: new Set(["cake"]) }), monday, [])).toBe(false);
    expect(matchesRule(r, candidate("c"), monday, [])).toBe(false);
  });

  it("counts anyone's labels for the household scope and only the creator's for mine", () => {
    const labelled = candidate("a", { labelsByUser: new Map([["ben", new Set(["toTry"])]]) });
    expect(matchesRule(rule({ labelId: "toTry" }), labelled, monday, [])).toBe(true);
    expect(matchesRule(rule({ labelId: "toTry", labelScope: "mine" }), labelled, monday, [])).toBe(false);
    expect(matchesRule(rule({ labelId: "toTry", labelScope: "mine", createdBy: "ben" }), labelled, monday, [])).toBe(true);
    expect(matchesRule(rule({ labelId: "toTry", labelScope: "mine", createdBy: null }), labelled, monday, [])).toBe(false);
  });

  it("limits time and difficulty", () => {
    expect(matchesRule(rule({ maxTotalMinutes: 30 }), candidate("a", { totalMinutes: 30 }), monday, [])).toBe(true);
    expect(matchesRule(rule({ maxTotalMinutes: 30 }), candidate("a", { totalMinutes: 31 }), monday, [])).toBe(false);
    expect(matchesRule(rule({ maxDifficulty: 2 }), candidate("a", { difficulty: 3 }), monday, [])).toBe(false);
    // Unset (0) is unknown: not quick, not easy
    expect(matchesRule(rule({ maxDifficulty: 2 }), candidate("a", { difficulty: 0 }), monday, [])).toBe(false);
    expect(matchesRule(rule({ maxTotalMinutes: 30 }), candidate("a", { totalMinutes: 0 }), monday, [])).toBe(false);
    expect(matchesRule(rule(), candidate("a", { totalMinutes: 0, difficulty: 0 }), monday, [])).toBe(true);
  });

  it("skips recipes cooked within the last N days", () => {
    const r = rule({ notCookedDays: 30 });
    expect(matchesRule(r, candidate("a", { lastCookedOn: "2026-11-20" }), monday, [])).toBe(false);
    expect(matchesRule(r, candidate("a", { lastCookedOn: "2026-11-14" }), monday, [])).toBe(true);
    expect(matchesRule(r, candidate("a"), monday, [])).toBe(true);
  });

  it("skips recipes planned within N days before or after", () => {
    const r = rule({ noRepeatDays: 3 });
    expect(matchesRule(r, candidate("a"), monday, [{ date: "2026-12-12", recipeId: "a" }])).toBe(false);
    expect(matchesRule(r, candidate("a"), monday, [{ date: "2026-12-16", recipeId: "a" }])).toBe(false);
    expect(matchesRule(r, candidate("a"), monday, [{ date: "2026-12-17", recipeId: "a" }])).toBe(true);
    expect(matchesRule(r, candidate("a"), monday, [{ date: monday, recipeId: "b" }])).toBe(true);
  });

  it("matches nothing for a rule that lost its categories", () => {
    expect(matchesRule(rule({ matchNothing: true }), candidate("a"), monday, [])).toBe(false);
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

import type { UseUpFoods } from "./useUpScore";
import { createHash } from "node:crypto";
import { daysBetween, isoWeekday } from "@risu/shared/calendarDate";
import { compareScores, plannedWindow, shareScore, slotUseUp, toBuyOf } from "./useUpScore";

/** A recipe the plan may pick, with what the rules look at */
export interface Candidate {
  id: string;
  totalMinutes: number;
  difficulty: number;
  categoryIds: Set<string>;
  /** Label ids by the user who put them on the recipe */
  labelsByUser: Map<string, Set<string>>;
  /** Plan-local date the household last cooked it, null if never */
  lastCookedOn: string | null;
}

export interface FillRule {
  id: string;
  name: string;
  slotIds: string[];
  weekdays: number[];
  /** Only categories that still exist */
  categoryIds: string[];
  labelId: string | null;
  labelScope: "household" | "mine";
  createdBy: string | null;
  maxTotalMinutes: number | null;
  maxDifficulty: number | null;
  noRepeatDays: number | null;
  notCookedDays: number | null;
  /** The rule lost all its categories or its label: it must match nothing instead of everything */
  matchNothing: boolean;
}

export interface PlannedRecipe {
  date: string;
  recipeId: string;
}

export interface Placement {
  date: string;
  slotId: string;
  recipeId: string;
  ruleId: string;
  ruleName: string;
}

/** The dates each recipe is planned on, so that a no-repeat check does not walk the whole plan for every recipe */
type PlannedDates = ReadonlyMap<string, readonly string[]>;

export function plannedDatesOf(planned: readonly PlannedRecipe[]): PlannedDates {
  const dates = new Map<string, string[]>();
  for (const { recipeId, date } of planned) {
    const known = dates.get(recipeId);
    if (known) known.push(date);
    else dates.set(recipeId, [date]);
  }
  return dates;
}

/** Whether a recipe passes the rule's filters for `date`; `planned` is what the plan holds around it (for no-repeat) */
export function matchesRule(rule: FillRule, candidate: Candidate, date: string, planned: PlannedDates = new Map()): boolean {
  if (rule.matchNothing) {
    return false;
  }
  if (rule.categoryIds.length > 0 && !rule.categoryIds.some((id) => candidate.categoryIds.has(id))) {
    return false;
  }
  if (rule.labelId) {
    const labelled = (labels: Set<string> | undefined) => labels?.has(rule.labelId as string) === true;
    const passes = rule.labelScope === "mine" ? labelled(rule.createdBy ? candidate.labelsByUser.get(rule.createdBy) : undefined) : [...candidate.labelsByUser.values()].some(labelled);
    if (!passes) {
      return false;
    }
  }
  // A recipe without times or difficulty (0) is unknown, not quick or easy, like the recipe list treats it
  if (rule.maxTotalMinutes !== null && (candidate.totalMinutes === 0 || candidate.totalMinutes > rule.maxTotalMinutes)) {
    return false;
  }
  if (rule.maxDifficulty !== null && (candidate.difficulty === 0 || candidate.difficulty > rule.maxDifficulty)) {
    return false;
  }
  if (rule.notCookedDays !== null && candidate.lastCookedOn !== null && daysBetween(candidate.lastCookedOn, date) < rule.notCookedDays) {
    return false;
  }
  const noRepeat = rule.noRepeatDays;
  if (noRepeat !== null && planned.get(candidate.id)?.some((plannedOn) => Math.abs(daysBetween(plannedOn, date)) < noRepeat)) {
    return false;
  }
  return true;
}

/** With "Use up ingredients" on: what the fill needs to prefer recipes that use fresh foods of the days before */
export interface FillUseUp {
  /** The plan's today: days before it do not count, nobody knows what was eaten then */
  today: string;
  /** The counted foods of a recipe (see `isCountedLine`) */
  foodsOf: (recipeId: string) => readonly string[];
  foods: UseUpFoods;
}

/**
 * The part of the pool that best uses up the fresh foods of the recipes planned from today up to the day before
 * `date` (see `shareScore`, fewer foods to buy breaking ties); the whole pool when none of it shares any. Recipes planned from today up to `date` itself
 * (other slots of the day, and what this fill placed before) get no preference: they share everything and need
 * nothing, so they would win every time and repeat.
 */
export function preferUsingUp<T extends { recipeId: string }>(pool: readonly T[], date: string, planned: readonly PlannedRecipe[], useUp: FillUseUp): readonly T[] {
  const window = plannedWindow(planned, useUp.today, date).map((entry) => ({ ...entry, foodIds: useUp.foodsOf(entry.recipeId) }));
  const slot = slotUseUp(window, date, useUp.foods);
  if (slot.fresh.length === 0) return pool;
  const already = new Set(planned.filter((entry) => entry.date >= useUp.today && entry.date <= date).map((entry) => entry.recipeId));
  const scored = pool.filter((entry) => !already.has(entry.recipeId)).map((entry) => ({ entry, score: shareScore(useUp.foodsOf(entry.recipeId), slot).score }));
  const top = scored.reduce((best, next) => Math.max(best, next.score), 0);
  if (top === 0) return pool;
  // Fewer foods to buy breaks ties, worked out only for the ones that tie
  const tied = scored.filter((scoredEntry) => compareScores(scoredEntry.score, top) === 0).map(({ entry }) => ({ entry, toBuy: toBuyOf(useUp.foodsOf(entry.recipeId), slot) }));
  const fewest = Math.min(...tied.map((scoredEntry) => scoredEntry.toBuy));
  return tied.filter((scoredEntry) => scoredEntry.toBuy === fewest).map((scoredEntry) => scoredEntry.entry);
}

export const rulesFor = (rules: readonly FillRule[], slotId: string, date: string): FillRule[] => rules.filter((rule) => rule.slotIds.includes(slotId) && rule.weekdays.includes(isoWeekday(date)));

interface SlotPoolArgs {
  rules: readonly FillRule[];
  slotId: string;
  date: string;
  candidates: readonly Candidate[];
  planned: readonly PlannedRecipe[];
  /** A recipe to leave out: the one the slot holds */
  exclude?: string;
}

/** The recipes the rules allow for a slot: all rules that apply to it and the weekday add their matches, each recipe once with the first rule it passes */
export function slotPool(args: SlotPoolArgs): { recipeId: string; candidate: Candidate; rule: FillRule }[] {
  const applying = rulesFor(args.rules, args.slotId, args.date);
  const planned = plannedDatesOf(args.planned);
  return args.candidates.flatMap((candidate) => {
    const rule = candidate.id === args.exclude ? undefined : applying.find((entry) => matchesRule(entry, candidate, args.date, planned));
    return rule ? [{ recipeId: candidate.id, candidate, rule }] : [];
  });
}

/**
 * Candidates in a fair order: never cooked nor planned first, then the ones that were longest ago (what is planned
 * ahead comes last). `seed` (the slot) mixes the ones that tie, so a slot always shows the same order and another
 * slot another one.
 */
export function longestUnusedFirst(candidates: readonly Candidate[], planned: readonly PlannedRecipe[], seed: string): Candidate[] {
  const lastPlanned = new Map<string, string>();
  for (const { recipeId, date } of planned) {
    if (date > (lastPlanned.get(recipeId) ?? "")) lastPlanned.set(recipeId, date);
  }
  const keyed = candidates.map((candidate) => {
    const [cooked, plannedOn] = [candidate.lastCookedOn ?? "", lastPlanned.get(candidate.id) ?? ""];
    return { candidate, lastUsed: cooked > plannedOn ? cooked : plannedOn, mixed: createHash("sha1").update(`${seed}|${candidate.id}`).digest("hex") };
  });
  // Plain comparisons: dates and hashes, and there may be thousands
  const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
  return keyed.sort((a, b) => compare(a.lastUsed, b.lastUsed) || compare(a.mixed, b.mixed)).map((entry) => entry.candidate);
}

/**
 * One random recipe for a slot from its pool (see `slotPool`; with `useUp`, narrowed to the recipes that best use up
 * fresh foods, see `preferUsingUp`). Null when no rule applies or nothing matches.
 */
export function pickForSlot(args: SlotPoolArgs & { random: () => number; useUp?: FillUseUp }): { recipeId: string; rule: FillRule } | null {
  const pool = slotPool(args);
  const preferred = args.useUp ? preferUsingUp(pool, args.date, args.planned, args.useUp) : pool;
  return preferred.length === 0 ? null : preferred[Math.floor(args.random() * preferred.length)];
}

/**
 * The pure core of the fill: places recipes into the free slots of `dates` (in date, then slot order, so
 * no-repeat and using up see what was placed before). `taken` holds `date|slotId` of every slot that is not free: filled,
 * manual or cleared. Nothing in it is ever returned, so a second run with the result added finds nothing to do.
 */
export function planFill(args: { dates: readonly string[]; slotIds: readonly string[]; rules: readonly FillRule[]; taken: ReadonlySet<string>; planned: readonly PlannedRecipe[]; candidates: readonly Candidate[]; random: () => number; useUp?: FillUseUp }): Placement[] {
  const planned = [...args.planned];
  const placements: Placement[] = [];
  for (const date of args.dates) {
    for (const slotId of args.slotIds) {
      if (args.taken.has(takenKey(date, slotId))) {
        continue;
      }
      const pick = pickForSlot({ rules: args.rules, slotId, date, candidates: args.candidates, planned, random: args.random, useUp: args.useUp });
      if (pick) {
        placements.push({ date, slotId, recipeId: pick.recipeId, ruleId: pick.rule.id, ruleName: pick.rule.name });
        planned.push({ date, recipeId: pick.recipeId });
      }
    }
  }
  return placements;
}

export const takenKey = (date: string, slotId: string) => `${date}|${slotId}`;

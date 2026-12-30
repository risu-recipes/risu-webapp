import type { FoodContent } from "@risu/shared/foods/contents";
import type { UseUpFoods } from "./useUpScore";
import { createHash } from "node:crypto";
import { daysBetween, isoWeekday } from "@risu/shared/calendarDate";
import { compareScores, plannedWindow, shareScoreAlone, slotUseUp, toBuyOf } from "./useUpScore";

export interface Candidate {
  /** See `refOf` */
  id: string;
  /** For a copy of a recipe from elsewhere (see `originalRefOf`): planning or cooking one counts for both */
  original?: string;
  /** From Discover, in nobody's recipes */
  isUnsaved?: boolean;
  totalMinutes: number;
  difficulty: number;
  categoryIds: Set<string>;
  /** Label ids by the user who put them on the recipe */
  labelsByUser: Map<string, Set<string>>;
  /** Plan-local date the household last cooked it, null if never */
  lastCookedOn: string | null;
  contents: ReadonlySet<FoodContent>;
  /** The counted foods, where they are not in `recipe_foods` */
  foods?: readonly string[];
}

export const originalOf = ({ id, original }: Pick<Candidate, "id" | "original">): string => original ?? id;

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
  /** By the needs of everyone in the plan, unless the rule ignores them, and by its own */
  leavesOut: readonly FoodContent[];
  includeDiscover: boolean;
  /** True when the rule lost all its categories or its label: it must match nothing instead of everything */
  matchNothing: boolean;
}

export interface PlannedRecipe {
  date: string;
  /** See `refOf` */
  recipeId: string;
  /** See `Candidate` */
  original?: string;
}

export interface Placement extends PlannedRecipe {
  slotId: string;
  ruleId: string;
  ruleName: string;
}

/** By `original`. Spares no-repeat checks from walking the whole plan */
type PlannedDates = ReadonlyMap<string, readonly string[]>;

export function plannedDatesOf(planned: readonly PlannedRecipe[]): PlannedDates {
  const dates = new Map<string, string[]>();
  for (const { recipeId, original = recipeId, date } of planned) {
    const known = dates.get(original);
    if (known) known.push(date);
    else dates.set(original, [date]);
  }
  return dates;
}

/** `planned` is what the plan holds around `date`, for the no-repeat check */
export function matchesRule(rule: FillRule, candidate: Candidate, date: string, planned: PlannedDates = new Map()): boolean {
  if (rule.matchNothing || (candidate.isUnsaved && !rule.includeDiscover)) {
    return false;
  }
  if (rule.leavesOut.some((content) => candidate.contents.has(content))) {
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
  // 0 means unknown, not quick or easy, as in the recipe list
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
  if (noRepeat !== null && planned.get(originalOf(candidate))?.some((plannedOn) => Math.abs(daysBetween(plannedOn, date)) < noRepeat)) {
    return false;
  }
  return true;
}

export interface FillUseUp {
  /** Days before today do not count: nobody knows what was eaten */
  today: string;
  /** The counted foods of a recipe (see `isCountedLine`) */
  foodsOf: (recipeId: string) => readonly string[];
  foods: UseUpFoods;
}

/**
 * Keeps the recipes that best use up foods planned before `date`, or the whole pool when none does. Recipes
 * already planned from today to `date` get no preference, as they share everything and would always win
 */
export function preferUsingUp<T extends { recipeId: string; original?: string }>(pool: readonly T[], date: string, planned: readonly PlannedRecipe[], useUp: FillUseUp): readonly T[] {
  const window = plannedWindow(planned, useUp.today, date).map((entry) => ({ ...entry, foodIds: useUp.foodsOf(entry.recipeId) }));
  const slot = slotUseUp(window, date, useUp.foods);
  if (slot.fresh.length === 0) return pool;
  const already = new Set(planned.filter((entry) => entry.date >= useUp.today && entry.date <= date).map((entry) => entry.original ?? entry.recipeId));
  const scored = pool.filter((entry) => !already.has(entry.original ?? entry.recipeId)).map((entry) => ({ entry, score: shareScoreAlone(useUp.foodsOf(entry.recipeId), slot) }));
  const top = scored.reduce((best, next) => Math.max(best, next.score), 0);
  if (top === 0) return pool;
  // Computed only for ties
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
  /** The `original` of a recipe to leave out: the one the slot holds */
  exclude?: string;
}

/** All applicable rules add matches; each recipe once, under its first rule */
export function slotPool(args: SlotPoolArgs): { recipeId: string; original?: string; candidate: Candidate; rule: FillRule }[] {
  const applying = rulesFor(args.rules, args.slotId, args.date);
  const planned = plannedDatesOf(args.planned);
  return args.candidates.flatMap((candidate) => {
    const rule = originalOf(candidate) === args.exclude ? undefined : applying.find((entry) => matchesRule(entry, candidate, args.date, planned));
    return rule ? [{ recipeId: candidate.id, original: candidate.original, candidate, rule }] : [];
  });
}

/** Never used first, then longest ago; `seed` orders ties stably per slot */
export function longestUnusedFirst(candidates: readonly Candidate[], planned: readonly PlannedRecipe[], seed: string): Candidate[] {
  const lastPlanned = new Map<string, string>();
  for (const { recipeId, original = recipeId, date } of planned) {
    if (date > (lastPlanned.get(original) ?? "")) lastPlanned.set(original, date);
  }
  const keyed = candidates.map((candidate) => {
    const [cooked, plannedOn] = [candidate.lastCookedOn ?? "", lastPlanned.get(originalOf(candidate)) ?? ""];
    return { candidate, lastUsed: cooked > plannedOn ? cooked : plannedOn, mixed: createHash("sha1").update(`${seed}|${candidate.id}`).digest("hex") };
  });
  // Plain comparison for speed
  const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
  return keyed.sort((a, b) => compare(a.lastUsed, b.lastUsed) || compare(a.mixed, b.mixed)).map((entry) => entry.candidate);
}

/** Discover has far more recipes than most people save. One side is drawn first, so the saved ones keep half of the chance */
function drawSide<T extends { candidate: Candidate }>(pool: readonly T[], random: () => number): readonly T[] {
  const unsaved = pool.filter(({ candidate }) => candidate.isUnsaved);
  if (unsaved.length === 0 || unsaved.length === pool.length) return pool;
  return random() < 0.5 ? unsaved : pool.filter(({ candidate }) => !candidate.isUnsaved);
}

/** Random from `slotPool`, narrowed by `preferUsingUp` with `useUp`; null if nothing matches */
export function pickForSlot(args: SlotPoolArgs & { random: () => number; useUp?: FillUseUp }): { recipeId: string; candidate: Candidate; rule: FillRule } | null {
  const pool = drawSide(slotPool(args), args.random);
  const preferred = args.useUp ? preferUsingUp(pool, args.date, args.planned, args.useUp) : pool;
  return preferred.length === 0 ? null : preferred[Math.floor(args.random() * preferred.length)];
}

/** Fills in date then slot order, so later picks see earlier ones. Never returns `taken` (`date|slotId`) slots */
export function planFill(args: { dates: readonly string[]; slotIds: readonly string[]; rules: readonly FillRule[]; taken: ReadonlySet<string>; planned: readonly PlannedRecipe[]; candidates: readonly Candidate[]; random: () => number; useUp?: FillUseUp; exclude?: string }): Placement[] {
  const planned = [...args.planned];
  const placements: Placement[] = [];
  for (const date of args.dates) {
    for (const slotId of args.slotIds) {
      if (args.taken.has(takenKey(date, slotId))) {
        continue;
      }
      const pick = pickForSlot({ rules: args.rules, slotId, date, candidates: args.candidates, planned, random: args.random, useUp: args.useUp, exclude: args.exclude });
      if (pick) {
        const placement = { date, slotId, recipeId: pick.recipeId, original: pick.candidate.original, ruleId: pick.rule.id, ruleName: pick.rule.name };
        placements.push(placement);
        planned.push(placement);
      }
    }
  }
  return placements;
}

export const takenKey = (date: string, slotId: string) => `${date}|${slotId}`;

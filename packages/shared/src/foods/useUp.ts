import type { ParentOf } from "./pantry";
import { daysBetween } from "../calendarDate";
import { alwaysThere, lineOf } from "./pantry";

/**
 * Foods that keep longer than this (pasta, rice, salt) are no reason to cook something soon, so they never count as
 * shared. They still count as bought for "+N to buy".
 */
export const longKeeperDays = 30;

/** A recipe planned before the slot, with the foods it counts (see `isCountedLine`) */
export interface PlannedFoods {
  date: string;
  recipeId: string;
  foodIds: readonly string[];
}

/** What scoring needs to know about the foods */
export interface UseUpFoods {
  /** How many days a food keeps at home; null when unknown (then it never counts as shared) */
  keepsDaysOf: (foodId: string) => number | null | undefined;
  parentOf: ParentOf;
  /** The pantry basics; never shared and never to buy */
  staples: readonly string[];
}

/** A food bought for an earlier day that is still fresh on the slot's day */
export interface FreshFood {
  foodId: string;
  /** Days it still keeps after the slot's day, at least 1; fewer means it should be used sooner */
  daysLeft: number;
  /** The days of the planned recipes it was bought for, earliest first */
  dates: string[];
}

/**
 * The window of a slot: the recipes planned from today up to the day before the slot. The slot's own day does not
 * count, and neither do past days, since nobody knows what was really eaten then.
 */
export function plannedWindow<T extends { date: string }>(planned: readonly T[], today: string, slotDate: string): T[] {
  return planned.filter((entry) => entry.date >= today && entry.date < slotDate);
}

/** Foods that differ by less than this score the same (scores are sums of fractions, so floats may differ in the last bit) */
const scoreTolerance = 1e-9;

/** Long keepers and foods of unknown keeping: what was bought for an earlier day is still there */
const keepsLong = (foodId: string, foods: UseUpFoods) => {
  const keeps = foods.keepsDaysOf(foodId);
  return keeps === null || keeps === undefined || keeps > longKeeperDays;
};

/** Every food the staples stand for (see `stapleCovers`): the staples, their broader foods, and water */
function stapleCoverage(foods: UseUpFoods): Set<string> {
  return new Set([...alwaysThere, ...foods.staples.flatMap((staple) => lineOf(staple, foods.parentOf))]);
}

/**
 * The foods of the window that are still fresh on `slotDate`: a food of day d counts on day D while D - d is less
 * than its keeping days minus one (a day of margin). Long keepers, foods of unknown keeping and staples are left out.
 */
export function freshFoodsFor(window: readonly PlannedFoods[], slotDate: string, foods: UseUpFoods, staples = stapleCoverage(foods)): FreshFood[] {
  const fresh = new Map<string, FreshFood>();
  for (const entry of window) {
    const age = daysBetween(entry.date, slotDate);
    for (const foodId of entry.foodIds) {
      if (keepsLong(foodId, foods) || staples.has(foodId)) continue;
      const daysLeft = (foods.keepsDaysOf(foodId) as number) - 1 - age;
      if (daysLeft < 1) continue;
      const known = fresh.get(foodId);
      if (!known) {
        fresh.set(foodId, { foodId, daysLeft, dates: [entry.date] });
      } else {
        known.daysLeft = Math.min(known.daysLeft, daysLeft);
        if (!known.dates.includes(entry.date)) known.dates = [...known.dates, entry.date].sort();
      }
    }
  }
  return [...fresh.values()];
}

/** What scoring for one slot needs, worked out once for all candidates (see `slotUseUp`) */
export interface SlotUseUp {
  fresh: readonly FreshFood[];
  /** The fresh foods of a food's family (see `sameFamily`), the most urgent first */
  sharesOf: (foodId: string) => readonly FreshFood[];
  /** Whether a food is there on the slot's day: a staple stands for it, or the window bought it and still has it */
  isCovered: (foodId: string) => boolean;
}

const byUrgency = (a: FreshFood, b: FreshFood) => a.daysLeft - b.daysLeft || a.foodId.localeCompare(b.foodId);

/** Builds the lookups of a slot once, so scoring thousands of recipes walks each food's family once */
export function slotUseUp(window: readonly PlannedFoods[], slotDate: string, foods: UseUpFoods): SlotUseUp {
  const { parentOf } = foods;
  const staples = stapleCoverage(foods);
  const fresh = freshFoodsFor(window, slotDate, foods, staples);
  // The fresh foods by every food of their line, so a broader food finds its kinds without walking them all
  const freshByLine = new Map<string, FreshFood[]>();
  for (const food of fresh) {
    for (const member of lineOf(food.foodId, parentOf)) freshByLine.set(member, [...(freshByLine.get(member) ?? []), food]);
  }
  // A fresh food bought for an earlier day is gone by the slot's day once it no longer keeps; long keepers stay
  const bought = new Set([...fresh.map((food) => food.foodId), ...window.flatMap((entry) => entry.foodIds).filter((id) => keepsLong(id, foods))]);
  const boughtLines = new Set([...bought].flatMap((id) => lineOf(id, parentOf)));
  const shares = new Map<string, readonly FreshFood[]>();
  const covered = new Map<string, boolean>();
  return {
    fresh,
    sharesOf: (foodId) => {
      let found = shares.get(foodId);
      if (!found) {
        const line = lineOf(foodId, parentOf);
        const family = new Set([...(freshByLine.get(foodId) ?? []), ...fresh.filter((food) => line.includes(food.foodId))]);
        found = [...family].sort(byUrgency);
        shares.set(foodId, found);
      }
      return found;
    },
    isCovered: (foodId) => {
      let found = covered.get(foodId);
      if (found === undefined) {
        // A staple that is this food or a kind of it, or a bought food of its family (see `coveredBy`)
        found = staples.has(foodId) || boughtLines.has(foodId) || lineOf(foodId, parentOf).some((id) => bought.has(id));
        covered.set(foodId, found);
      }
      return found;
    },
  };
}

/** How well a recipe uses up what was bought for the days before */
export interface UseUpScore {
  /**
   * Higher is better: each of its foods that shares a fresh food counts 1, plus more the sooner that food must be used
   * (1 / days left). A food counts once, and a fresh food once.
   */
  score: number;
  /** The fresh foods it shares, the most urgent first */
  shared: string[];
  /** The days those foods were bought for, earliest first */
  days: string[];
}

/** The share part of the score (see `UseUpScore`) */
export function shareScore(foodIds: readonly string[], slot: SlotUseUp): UseUpScore {
  const used = new Set<string>();
  const sharing: FreshFood[] = [];
  for (const id of new Set(foodIds)) {
    const match = slot.sharesOf(id).find((food) => !used.has(food.foodId));
    if (!match) continue;
    used.add(match.foodId);
    sharing.push(match);
  }
  sharing.sort(byUrgency);
  return {
    score: sharing.reduce((sum, food) => sum + 1 + 1 / food.daysLeft, 0),
    shared: sharing.map((food) => food.foodId),
    days: [...new Set(sharing.flatMap((food) => food.dates))].sort(),
  };
}

/** A recipe's counted foods that neither the staples nor what the window bought and still has on the slot's day cover */
export const toBuyOf = (foodIds: readonly string[], slot: SlotUseUp): number => [...new Set(foodIds)].filter((id) => !slot.isCovered(id)).length;

/** Scores a recipe's counted foods for a slot (see `slotUseUp`) */
export function useUpScore(foodIds: readonly string[], slot: SlotUseUp): UseUpScore & { toBuy: number } {
  return { ...shareScore(foodIds, slot), toBuy: toBuyOf(foodIds, slot) };
}

/** Higher first; scores within a rounding error are equal */
export const compareScores = (a: number, b: number): number => (Math.abs(a - b) < scoreTolerance ? 0 : b - a);

/** Better first: the higher score, then fewer foods to buy */
export const compareUseUp = (a: Pick<UseUpScore, "score"> & { toBuy: number }, b: Pick<UseUpScore, "score"> & { toBuy: number }): number => compareScores(a.score, b.score) || a.toBuy - b.toBuy;

/**
 * The best candidates for a slot: scored against the window, only those that share at least one fresh food, best
 * first (ties keep the given order). Recipes already planned in the window, or in `samePlanned` (on the slot's own
 * day), are left out: they share everything and need nothing, so they would always win.
 */
export function rankByUseUp<T extends { id: string; foodIds: readonly string[] }>(candidates: readonly T[], window: readonly PlannedFoods[], slotDate: string, foods: UseUpFoods, samePlanned: readonly string[] = []): (UseUpScore & { toBuy: number; candidate: T })[] {
  const slot = slotUseUp(window, slotDate, foods);
  if (slot.fresh.length === 0) return [];
  const planned = new Set([...window.map((entry) => entry.recipeId), ...samePlanned]);
  return candidates
    .filter((candidate) => !planned.has(candidate.id))
    .map((candidate) => ({ candidate, ...shareScore(candidate.foodIds, slot) }))
    .filter((scored) => scored.score > 0)
    .map((scored) => ({ ...scored, toBuy: toBuyOf(scored.candidate.foodIds, slot) }))
    .sort(compareUseUp);
}

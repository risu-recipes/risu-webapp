import type { ParentOf } from "@risu/shared/foods/pantry";
import { daysBetween } from "@risu/shared/calendarDate";
import { alwaysThere, lineOf } from "@risu/shared/foods/pantry";

/** Foods keeping longer than this never count as shared, but still count as bought for "+N to buy". */
export const longKeeperDays = 30;

export interface PlannedFoods {
  date: string;
  recipeId: string;
  foodIds: readonly string[];
}

export interface UseUpFoods {
  /** How many days a food keeps at home; null when unknown (then it never counts as shared) */
  keepsDaysOf: (foodId: string) => number | null | undefined;
  parentOf: ParentOf;
  /** The pantry basics; never shared and never to buy */
  staples: readonly string[];
}

export interface FreshFood {
  foodId: string;
  /** Days it still keeps after the slot's day, at least 1; fewer means it should be used sooner */
  daysLeft: number;
  /** The days of the planned recipes it was bought for, earliest first */
  dates: string[];
}

/** Recipes planned from today up to the day before the slot; past days are not known to be eaten. */
export function plannedWindow<T extends { date: string }>(planned: readonly T[], today: string, slotDate: string): T[] {
  return planned.filter((entry) => entry.date >= today && entry.date < slotDate);
}

/** Scores this close count as equal: they are sums of fractions, so floats may differ in the last bit */
const scoreTolerance = 1e-9;

const keepsLong = (foodId: string, foods: UseUpFoods) => {
  const keeps = foods.keepsDaysOf(foodId);
  return keeps === null || keeps === undefined || keeps > longKeeperDays;
};

/** The staples, their broader foods, and water (see `stapleCovers`) */
function stapleCoverage(foods: UseUpFoods): Set<string> {
  return new Set([...alwaysThere, ...foods.staples.flatMap((staple) => lineOf(staple, foods.parentOf))]);
}

/** A food of day d counts on day D while D - d < keeping days - 1 (a day of margin). */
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

export interface SlotUseUp {
  fresh: readonly FreshFood[];
  /** The fresh foods of a food's family (see `sameFamily`), the most urgent first */
  sharesOf: (foodId: string) => readonly FreshFood[];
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
  // Foods that no longer keep are gone; long keepers stay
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
        found = staples.has(foodId) || boughtLines.has(foodId) || lineOf(foodId, parentOf).some((id) => bought.has(id));
        covered.set(foodId, found);
      }
      return found;
    },
  };
}

export interface UseUpScore {
  /** Each food sharing a fresh food counts 1 + 1 / days left; each food and fresh food only once */
  score: number;
  /** Most urgent first */
  shared: string[];
  /** The days the shared foods were bought for, earliest first */
  days: string[];
}

function sharedFoods(foodIds: readonly string[], slot: SlotUseUp): FreshFood[] {
  const used = new Set<string>();
  const sharing: FreshFood[] = [];
  for (const id of new Set(foodIds)) {
    const match = slot.sharesOf(id).find((food) => !used.has(food.foodId));
    if (!match) continue;
    used.add(match.foodId);
    sharing.push(match);
  }
  return sharing;
}

const scoreOf = (sharing: readonly FreshFood[]): number => sharing.reduce((sum, food) => sum + 1 + 1 / food.daysLeft, 0);

/** Only the `score` of `shareScore`: a fill needs it for every recipe and slot, and Discover can have thousands */
export const shareScoreAlone = (foodIds: readonly string[], slot: SlotUseUp): number => scoreOf(sharedFoods(foodIds, slot));

export function shareScore(foodIds: readonly string[], slot: SlotUseUp): UseUpScore {
  const sharing = sharedFoods(foodIds, slot).sort(byUrgency);
  return {
    score: scoreOf(sharing),
    shared: sharing.map((food) => food.foodId),
    days: [...new Set(sharing.flatMap((food) => food.dates))].sort(),
  };
}

/** Counted foods covered by neither staples nor still-fresh purchases */
export const toBuyOf = (foodIds: readonly string[], slot: SlotUseUp): number => [...new Set(foodIds)].filter((id) => !slot.isCovered(id)).length;

export const compareScores = (a: number, b: number): number => (Math.abs(a - b) < scoreTolerance ? 0 : b - a);

export const compareUseUp = (a: Pick<UseUpScore, "score"> & { toBuy: number }, b: Pick<UseUpScore, "score"> & { toBuy: number }): number => compareScores(a.score, b.score) || a.toBuy - b.toBuy;

/** Ties keep the given order. Recipes in the window or `samePlanned` are left out: they would always win. */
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

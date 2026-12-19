import { daysBetween, isoWeekday } from "@risu/shared/calendarDate";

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

/** Whether a recipe passes the rule's filters for `date`; `planned` is what the plan holds around it (for no-repeat) */
export function matchesRule(rule: FillRule, candidate: Candidate, date: string, planned: readonly PlannedRecipe[]): boolean {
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
  if (noRepeat !== null && planned.some((entry) => entry.recipeId === candidate.id && Math.abs(daysBetween(entry.date, date)) < noRepeat)) {
    return false;
  }
  return true;
}

export const rulesFor = (rules: readonly FillRule[], slotId: string, date: string): FillRule[] => rules.filter((rule) => rule.slotIds.includes(slotId) && rule.weekdays.includes(isoWeekday(date)));

/**
 * One random recipe for a slot: all rules that apply to the slot and weekday add their matches to one pool.
 * Null when no rule applies or nothing matches.
 */
export function pickForSlot(args: { rules: readonly FillRule[]; slotId: string; date: string; candidates: readonly Candidate[]; planned: readonly PlannedRecipe[]; random: () => number; exclude?: string }): { recipeId: string; rule: FillRule } | null {
  const applying = rulesFor(args.rules, args.slotId, args.date);
  const pool: { recipeId: string; rule: FillRule }[] = [];
  for (const candidate of args.candidates) {
    if (candidate.id === args.exclude) {
      continue;
    }
    const rule = applying.find((entry) => matchesRule(entry, candidate, args.date, args.planned));
    if (rule) {
      pool.push({ recipeId: candidate.id, rule });
    }
  }
  return pool.length === 0 ? null : pool[Math.floor(args.random() * pool.length)];
}

/**
 * The pure core of the fill: places recipes into the free slots of `dates` (in date, then slot order, so
 * no-repeat sees what was placed before). `taken` holds `date|slotId` of every slot that is not free: filled,
 * manual or cleared. Nothing in it is ever returned, so a second run with the result added finds nothing to do.
 */
export function planFill(args: { dates: readonly string[]; slotIds: readonly string[]; rules: readonly FillRule[]; taken: ReadonlySet<string>; planned: readonly PlannedRecipe[]; candidates: readonly Candidate[]; random: () => number }): Placement[] {
  const planned = [...args.planned];
  const placements: Placement[] = [];
  for (const date of args.dates) {
    for (const slotId of args.slotIds) {
      if (args.taken.has(takenKey(date, slotId))) {
        continue;
      }
      const pick = pickForSlot({ rules: args.rules, slotId, date, candidates: args.candidates, planned, random: args.random });
      if (pick) {
        placements.push({ date, slotId, recipeId: pick.recipeId, ruleId: pick.rule.id, ruleName: pick.rule.name });
        planned.push({ date, recipeId: pick.recipeId });
      }
    }
  }
  return placements;
}

export const takenKey = (date: string, slotId: string) => `${date}|${slotId}`;

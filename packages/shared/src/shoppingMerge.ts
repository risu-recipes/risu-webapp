import type { FoodAisle } from "./foods/foodData";
import type { ShoppingGroups, ShoppingItem } from "./shopping";
import type { MeasureUnitId, UnitSystem } from "./units";
import { foodAisles } from "./foods/foodData";
import { namesIn } from "./foods/search";
import { normalizeText } from "./shopping";
import { convertQuantity, fromBase, isMeasureUnit, MEASURE_UNITS, parseUnit, targetSystem } from "./units";

export type MergeUnits = UnitSystem;

/** Scaled unless the ingredient opts out */
export function scaledAmount(item: Pick<ShoppingItem, "amount" | "scales">, multiplier: number): number | null {
  if (item.amount === null) {
    return null;
  }
  return item.scales ? roundAmount(item.amount * multiplier) : item.amount;
}

/** When true, the unit is picked by the size of the amount (see `convertQuantity`) */
export function isAdjusted(item: Pick<ShoppingItem, "scales">, multiplier: number): boolean {
  return item.scales && multiplier !== 1;
}

export interface MergedPart {
  itemId: string;
  /** Null for manual items */
  recipeTitle: string | null;
  amount: number | null;
  unit: string;
}

export interface MergedAmount {
  amount: number | null;
  unit: string;
  /** The amount was converted or its unit picked by size; `unit` is then a `MeasureUnitId` */
  converted: boolean;
}

/** Named in the list's language */
export interface MergedFood {
  id: string;
  aisle: FoodAisle;
  name: string;
  plural: string;
}

/**
 * Items of the same food, else of the same name. `amount` is the first sum, and `more` holds amounts in units
 * that do not add up with it.
 */
export interface MergedLine extends MergedAmount {
  /** Stable for the same items (React key) */
  key: string;
  /** Food name (plural if >1), else item name */
  name: string;
  /** E.g. "2 + 200 g" */
  more: MergedAmount[];
  /** Null when the line's items are no food */
  food: MergedFood | null;
  checked: boolean;
  manual: boolean;
  /** To check all at once */
  itemIds: string[];
  /** Shows where the amount comes from */
  parts: MergedPart[];
}

export interface MergedList {
  lines: MergedLine[];
  /** Never merged */
  manual: MergedLine[];
}

/** Avoids 0.30000000000000004 */
function roundAmount(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

interface Entry {
  item: ShoppingItem;
  recipeTitle: string | null;
  amount: number | null;
  /** True when the amount was scaled to other servings than the recipe's */
  adjusted: boolean;
}

type System = MergeUnits;

/**
 * Measures merge only within a family that converts exactly; `metric` or `imperial` joins both systems (1 lb +
 * 200 g). Counted units merge under any spelling.
 */
function unitKind(unit: string, system: System): string {
  const id = parseUnit(unit);
  // "2 eggs" and "1 piece" count the same
  if (unit.trim() === "") {
    return "count:piece";
  }
  if (!id) {
    return `unit:${normalizeText(unit)}`;
  }
  if (!isMeasureUnit(id)) {
    return `count:${id}`;
  }
  const { dimension, system: own } = MEASURE_UNITS[id];
  // Spoons stay spoons in metric, but become cups in imperial
  return system === "original" || targetSystem(own, system) === "spoon" ? `${dimension}:${own}` : dimension;
}

/** Unit picked by the total's size */
function sumOf(entries: Entry[], system: System): { amount: number; unit: string; converted: boolean } {
  const first = entries[0];
  const sum = (factor: (entry: Entry) => number) => roundAmount(entries.reduce((total, entry) => total + (entry.amount ?? 0) * factor(entry), 0));
  const measure = entries.map((entry) => parseUnit(entry.item.unit)).filter((id): id is MeasureUnitId => id !== undefined && isMeasureUnit(id));
  if (measure.length !== entries.length) {
    return { amount: sum(() => 1), unit: first.item.unit, converted: false };
  }
  const factorOf = (entry: Entry) => MEASURE_UNITS[parseUnit(entry.item.unit) as MeasureUnitId].factor;
  const total = sum(factorOf);
  if (total === 0) {
    return { amount: 0, unit: first.item.unit, converted: false };
  }
  const { dimension, system: own } = MEASURE_UNITS[measure[0]];
  const target = targetSystem(own, system);
  const precise = measure.every((id) => MEASURE_UNITS[id].system === target);
  return { ...fromBase(total, dimension, target, { precise }), converted: true };
}

function amountOf(entries: Entry[], system: System): MergedAmount {
  const first = entries[0];
  if (first.amount === null) {
    // Only amountless items share this kind (see lineOf)
    return { amount: null, unit: first.item.unit, converted: false };
  }
  if (entries.length === 1) {
    const converted = convertQuantity(first.amount, first.item.unit, system, { adjusted: first.adjusted });
    return converted ? { ...converted, converted: true } : { amount: first.amount, unit: first.item.unit, converted: false };
  }
  return sumOf(entries, system);
}

/** True for more than one whole piece, where the food's plural fits */
function countsMore(amount: MergedAmount): boolean {
  return amount.amount !== null && amount.amount > 1 && (amount.unit.trim() === "" || parseUnit(amount.unit) === "piece");
}

function lineOf(entries: Entry[], key: string, manual: boolean, system: System, food: MergedFood | null): MergedLine {
  const parts = entries.map(({ item, recipeTitle, amount }) => ({ itemId: item.id, recipeTitle, amount, unit: item.unit }));
  const kinds = new Map<string, Entry[]>();
  for (const entry of entries) {
    // Amountless items only join each other
    const kind = entry.amount === null ? "none" : unitKind(entry.item.unit, system);
    kinds.set(kind, [...(kinds.get(kind) ?? []), entry]);
  }
  const amounts = [...kinds.values()].map((same) => amountOf(same, system));
  // Drop "to taste" beside an amount
  const shown = amounts.some((amount) => amount.amount !== null) ? amounts.filter((amount) => amount.amount !== null) : amounts.slice(0, 1);
  const [first, ...more] = shown;
  // Manual items keep their typed name; food only sets the aisle
  const name = food && !manual ? (shown.some(countsMore) ? food.plural : food.name) : entries[0].item.name;
  return { key, name, ...first, more, food, checked: entries[0].item.checked, manual, itemIds: entries.map((entry) => entry.item.id), parts };
}

function mergedFoodOf(item: ShoppingItem, language: string | undefined): MergedFood | null {
  if (!item.food) return null;
  const { id, aisle, names } = item.food;
  return { id, aisle, ...namesIn(names, language) };
}

/**
 * Display only. Merges by food, else name; checked and open never share a line. `units` converts first; manual
 * items are never converted or merged.
 */
export function mergeItems(list: ShoppingGroups, options: { units?: MergeUnits; language?: string } = {}): MergedList {
  const system = options.units ?? "original";
  const { language } = options;
  const lines = new Map<string, { entries: Entry[]; food: MergedFood | null }>();
  for (const group of list.recipes) {
    for (const item of group.items) {
      const entry = { item, recipeTitle: group.recipeTitle, amount: scaledAmount(item, group.amountMultiplier), adjusted: isAdjusted(item, group.amountMultiplier) };
      const food = mergedFoodOf(item, language);
      const key = `${food ? `food:${food.id}` : `name:${normalizeText(item.name)}`}|${item.checked ? "checked" : "open"}`;
      const line = lines.get(key);
      if (line) line.entries.push(entry);
      else lines.set(key, { entries: [entry], food });
    }
  }
  return {
    lines: [...lines].map(([key, { entries, food }]) => lineOf(entries, key, false, system, food)),
    manual: list.manual.map((item) => lineOf([{ item, recipeTitle: null, amount: item.amount, adjusted: false }], `manual:${item.id}`, true, "original", mergedFoodOf(item, language))),
  };
}

export interface AisleLines {
  aisle: FoodAisle;
  lines: MergedLine[];
}

/** In `foodAisles` order; no food goes under "other" */
export function linesByAisle(lines: MergedLine[]): AisleLines[] {
  const byAisle = new Map<FoodAisle, MergedLine[]>();
  for (const line of lines) {
    const aisle = line.food?.aisle ?? "other";
    byAisle.set(aisle, [...(byAisle.get(aisle) ?? []), line]);
  }
  return foodAisles.flatMap((aisle) => {
    const these = byAisle.get(aisle);
    return these ? [{ aisle, lines: these }] : [];
  });
}

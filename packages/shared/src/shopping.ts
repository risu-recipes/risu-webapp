import type { MeasureUnitId, UnitSystem } from "./units";
import { z } from "zod";
import { convertQuantity, fromBase, isMeasureUnit, MEASURE_UNITS, parseUnit, targetSystem } from "./units";

/** The user's unit setting */
export type MergeUnits = UnitSystem;

export const maxMultiplier = 1000;

const multiplierSchema = z.number().positive().max(maxMultiplier);
const nameSchema = z.string().trim().min(1).max(200);
const unitSchema = z.string().trim().max(40);
/** null means "no amount" (to taste, "milk") */
const amountSchema = z.number().min(0).max(1_000_000).nullable();

export const addRecipeSchema = z.object({
  recipeId: z.string().min(1).max(64),
  amountMultiplier: multiplierSchema.default(1),
});

export const recipeServingsSchema = z.object({ amountMultiplier: multiplierSchema });

export const manualItemSchema = z.object({ name: nameSchema, amount: amountSchema.default(null), unit: unitSchema.default("") });

export const manualItemPatchSchema = z
  .object({ name: nameSchema, amount: amountSchema, unit: unitSchema })
  .partial()
  .refine((patch) => Object.keys(patch).length > 0, "Send at least one field");

export const checkItemsSchema = z.object({
  ids: z.array(z.string().min(1).max(64)).min(1).max(500),
  checked: z.boolean(),
});

const itemSchema = z.object({
  id: z.string().min(1).max(64),
  listRecipeId: z.string().min(1).max(64).nullable(),
  ingredientId: z.string().max(64).nullable(),
  // Not nameSchema: undo puts back exactly what was removed, even a blank name from before names were required
  name: z.string().max(200),
  amount: z.number().min(0).nullable(),
  unit: z.string().max(40),
  scales: z.boolean(),
  checked: z.boolean(),
  position: z.number().int().min(0),
});

const recipeGroupSchema = z.object({
  id: z.string().min(1).max(64),
  recipeId: z.string().max(64).nullable(),
  recipeTitle: z.string().max(200),
  amountMultiplier: multiplierSchema,
  amountsTo: z.object({ amount: z.number().min(0), unit: z.string().max(40) }),
  position: z.number().int().min(0),
  addedAt: z.iso.datetime(),
  items: z.array(itemSchema).max(1000),
});

/** What a removal took out of the list; `POST /shopping-list/restore` puts it back */
export const removedSchema = z.object({
  recipes: z.array(recipeGroupSchema).max(500),
  /** Items without their recipe group in `recipes`: manual ones and ones of groups that stay */
  items: z.array(itemSchema).max(2000),
});

export const restoreSchema = z.object({ removed: removedSchema });

export type ShoppingItem = z.output<typeof itemSchema>;
export type ShoppingRecipeGroup = z.output<typeof recipeGroupSchema>;
export type ShoppingRemoved = z.output<typeof removedSchema>;

export interface ShoppingList {
  id: string;
  /** Counts up with every change, so a client can drop an older response than the one it has */
  version: number;
  /** Set while the list is the household's */
  household: { id: string; name: string } | null;
  recipes: ShoppingRecipeGroup[];
  /** Items typed in by hand, in their own group */
  manual: ShoppingItem[];
}

/** Response of the routes that remove something */
export interface ShoppingRemoval {
  list: ShoppingList;
  removed: ShoppingRemoved;
}

export type ShoppingGroups = Pick<ShoppingList, "recipes" | "manual">;

/** The amount as shown: scaled with the recipe's servings unless the ingredient opts out */
export function scaledAmount(item: Pick<ShoppingItem, "amount" | "scales">, multiplier: number): number | null {
  if (item.amount === null) {
    return null;
  }
  return item.scales ? roundAmount(item.amount * multiplier) : item.amount;
}

/** Whether the shown amount differs from the recipe's, so its unit is picked by size (see `convertQuantity`) */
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

/** One line on the list: one or more items of the same ingredient that can be added up */
export interface MergedLine {
  /** Stable while the same items are on the line, usable as a React key */
  key: string;
  name: string;
  amount: number | null;
  unit: string;
  /** The amount was converted or its unit picked by its size; `unit` is then a unit id (`MeasureUnitId`) */
  converted: boolean;
  checked: boolean;
  manual: boolean;
  /** Every item behind the line, to check them all at once */
  itemIds: string[];
  /** One entry per item, to show where the amount comes from */
  parts: MergedPart[];
}

export interface MergedList {
  lines: MergedLine[];
  /** Manual items, one line each: they are never merged with each other or with recipe items */
  manual: MergedLine[];
}

/** Case, spacing and a trailing dot do not make two units or names different */
export function normalizeText(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, " ").replace(/\.$/, "");
}

/** Avoids 0.1 + 0.2 showing as 0.30000000000000004 */
function roundAmount(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

interface Entry {
  item: ShoppingItem;
  recipeTitle: string | null;
  amount: number | null;
  /** Scaled to other servings than the recipe's */
  adjusted: boolean;
}

type System = MergeUnits;

/**
 * Which items can be added up. Measures merge within a family whose units convert exactly: metric
 * weight, metric volume, imperial weight, imperial volume, spoons. With `metric` or `imperial` the two
 * systems join (1 lb + 200 g). Counted units merge under any spelling ("piece" and "Stueck").
 */
function unitKind(unit: string, system: System): string {
  const id = parseUnit(unit);
  if (!id) {
    return `unit:${normalizeText(unit)}`;
  }
  if (!isMeasureUnit(id)) {
    return `count:${id}`;
  }
  const { dimension, system: own } = MEASURE_UNITS[id];
  return system === "original" || own === "spoon" ? `${dimension}:${own}` : dimension;
}

/** The amount and unit of several items of one kind, with the unit picked by the total's size */
function sumOf(entries: Entry[], system: System): { amount: number; unit: string; converted: boolean } {
  const first = entries[0];
  const sum = (factor: (entry: Entry) => number) => roundAmount(entries.reduce((total, entry) => total + (entry.amount ?? 0) * factor(entry), 0));
  const measure = entries.map((entry) => parseUnit(entry.item.unit)).filter((id): id is MeasureUnitId => id !== undefined && isMeasureUnit(id));
  if (measure.length !== entries.length) {
    // Counted and unknown units: one kind has one unit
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

function lineOf(entries: Entry[], key: string, manual: boolean, system: System): MergedLine {
  const parts = entries.map(({ item, recipeTitle, amount }) => ({ itemId: item.id, recipeTitle, amount, unit: item.unit }));
  const first = entries[0];
  const base = { key, name: first.item.name, checked: first.item.checked, manual, itemIds: entries.map((entry) => entry.item.id), parts };
  if (first.amount === null) {
    // Only items without an amount share a line (see mergeKey)
    return { ...base, amount: null, unit: first.item.unit, converted: false };
  }
  if (entries.length === 1) {
    const converted = convertQuantity(first.amount, first.item.unit, system, { adjusted: first.adjusted });
    return converted ? { ...base, ...converted, converted: true } : { ...base, amount: first.amount, unit: first.item.unit, converted: false };
  }
  return { ...base, ...sumOf(entries, system) };
}

/**
 * The list as the web shows it: the same ingredient of several recipes on one line when the amounts
 * can be added up (names compare without case and extra spaces; see `unitKind` for the units).
 * Checked and open items never share a line, so ticking a line ticks exactly its items. With
 * `units` set to metric or imperial the amounts are converted first (spoons, counted and unknown units
 * stay as written); manual items are never converted or merged. Items stay stored per recipe; this is
 * display only.
 */
export function mergeItems(list: ShoppingGroups, options: { units?: MergeUnits } = {}): MergedList {
  const system = options.units ?? "original";
  const groups = new Map<string, Entry[]>();
  for (const group of list.recipes) {
    for (const item of group.items) {
      const entry = { item, recipeTitle: group.recipeTitle, amount: scaledAmount(item, group.amountMultiplier), adjusted: isAdjusted(item, group.amountMultiplier) };
      const key = mergeKey(item, entry.amount, system);
      groups.set(key, [...(groups.get(key) ?? []), entry]);
    }
  }
  return {
    lines: [...groups].map(([key, entries]) => lineOf(entries, key, false, system)),
    manual: list.manual.map((item) => lineOf([{ item, recipeTitle: null, amount: item.amount, adjusted: false }], `manual:${item.id}`, true, "original")),
  };
}

function mergeKey(item: ShoppingItem, amount: number | null, system: System): string {
  const name = normalizeText(item.name);
  // Items without an amount only join each other: "to taste" has nothing to add up
  const kind = amount === null ? "none" : unitKind(item.unit, system);
  return `${name}|${kind}|${item.checked ? "checked" : "open"}`;
}

/** `changed.resource` of the live event for the shopping list */
export const shoppingListResource = "shoppingList";

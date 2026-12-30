import type { FoodAisle } from "./foods/foodData";
import type { ByFoodLanguage } from "./foods/foodLanguage";
import { z } from "zod";
import { recipeLimits } from "./recipe";
import { atLeastOneField, idSchema } from "./schemaParts";

export const maxMultiplier = 1000;

const multiplierSchema = z.number().positive().max(maxMultiplier);
const nameSchema = z.string().trim().min(1).max(recipeLimits.ingredientName);
const unitSchema = z.string().trim().max(recipeLimits.unit);
/** null = no amount (to taste, "milk") */
const amountSchema = z.number().min(0).max(1_000_000).nullable();

export const addRecipeSchema = z.object({
  recipeId: idSchema,
  amountMultiplier: multiplierSchema.default(1),
  /** E.g. only the missing; all when omitted */
  ingredientIds: z.array(idSchema).min(1).max(recipeLimits.ingredientsPerGroup).optional(),
});

export const recipeServingsSchema = z.object({ amountMultiplier: multiplierSchema });

export const manualItemSchema = z.object({ name: nameSchema, amount: amountSchema.default(null), unit: unitSchema.default("") });

export const manualItemPatchSchema = z
  .object({ name: nameSchema, amount: amountSchema, unit: unitSchema })
  .partial()
  .refine(...atLeastOneField);

export const checkItemsSchema = z.object({
  ids: z.array(idSchema).min(1).max(500),
  checked: z.boolean(),
});

const itemSchema = z.object({
  id: idSchema,
  listRecipeId: idSchema.nullable(),
  ingredientId: z.string().max(64).nullable(),
  // Not nameSchema: undo restores exactly, even old blank names
  name: z.string().max(recipeLimits.ingredientName),
  amount: z.number().min(0).nullable(),
  unit: z.string().max(recipeLimits.unit),
  scales: z.boolean(),
  checked: z.boolean(),
  position: z.number().int().min(0),
});

const recipeGroupSchema = z.object({
  id: idSchema,
  recipeId: z.string().max(64).nullable(),
  /** "<server key>/<recipe id>" for a recipe from another server or a source, which has no `recipeId` */
  outsideRef: z.string().max(200).nullable().default(null),
  recipeTitle: z.string().max(recipeLimits.title),
  amountMultiplier: multiplierSchema,
  amountsTo: z.object({ amount: z.number().min(0), unit: z.string().max(recipeLimits.unit) }),
  position: z.number().int().min(0),
  addedAt: z.iso.datetime(),
  /**
   * Holds only some of the recipe's lines ("Add 2 missing"); a full add or a merge from the meal plan adds the
   * rest
   */
  partial: z.boolean().default(false),
  items: z.array(itemSchema).max(1000),
});

/** Keeps the meal plan entries the group counted, so the plan does not add them again after an undo */
const removedGroupSchema = recipeGroupSchema.extend({ planEntryIds: z.array(idSchema).max(5000).default([]) });

/** For `POST /shopping-list/restore` */
export const removedSchema = z.object({
  recipes: z.array(removedGroupSchema).max(500),
  /** Manual items and items of groups that stay */
  items: z.array(itemSchema).max(2000),
});

export const restoreSchema = z.object({ removed: removedSchema });

export type StoredShoppingItem = z.output<typeof itemSchema>;
export type StoredShoppingGroup = z.output<typeof recipeGroupSchema>;

/** As stored (data export) */
export interface StoredShoppingGroups {
  recipes: StoredShoppingGroup[];
  manual: StoredShoppingItem[];
}

/** Names by language, at least one */
export interface ShoppingFood {
  id: string;
  aisle: FoodAisle;
  names: ByFoodLanguage<{ name: string; plural: string }>;
}

/** Stored item plus server-derived food */
export type ShoppingItem = StoredShoppingItem & { food: ShoppingFood | null };
export type ShoppingRecipeGroup = Omit<StoredShoppingGroup, "items"> & { items: ShoppingItem[] };
export type ShoppingRemoved = z.output<typeof removedSchema>;

export interface ShoppingList {
  id: string;
  /** Bumps on every change, to drop stale responses */
  version: number;
  /** Set for a household list */
  household: { id: string; name: string } | null;
  recipes: ShoppingRecipeGroup[];
  manual: ShoppingItem[];
}

export interface ShoppingRemoval {
  list: ShoppingList;
  removed: ShoppingRemoved;
}

export type ShoppingGroups = Pick<ShoppingList, "recipes" | "manual">;

/** Ignores case, spacing, trailing dot */
export function normalizeText(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, " ").replace(/\.$/, "");
}

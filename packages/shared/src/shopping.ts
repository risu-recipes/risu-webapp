import type { FoodAisle } from "./foods/foodData";
import type { ByFoodLanguage } from "./foods/foodLanguage";
import { z } from "zod";
import { recipeLimits } from "./recipe";
import { atLeastOneField, idSchema } from "./schemaParts";

export const maxMultiplier = 1000;

const multiplierSchema = z.number().positive().max(maxMultiplier);
const nameSchema = z.string().trim().min(1).max(recipeLimits.ingredientName);
const unitSchema = z.string().trim().max(recipeLimits.unit);
/** null means "no amount" (to taste, "milk") */
const amountSchema = z.number().min(0).max(1_000_000).nullable();

export const addRecipeSchema = z.object({
  recipeId: idSchema,
  amountMultiplier: multiplierSchema.default(1),
  /** Only these ingredients (what is missing at home); all of them when left out */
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
  // Not nameSchema: undo puts back exactly what was removed, even a blank name from before names were required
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
  recipeTitle: z.string().max(recipeLimits.title),
  amountMultiplier: multiplierSchema,
  amountsTo: z.object({ amount: z.number().min(0), unit: z.string().max(recipeLimits.unit) }),
  position: z.number().int().min(0),
  addedAt: z.iso.datetime(),
  /** It holds only some of the recipe's lines ("Add 2 missing"); a full add or a merge from the meal plan adds the rest */
  partial: z.boolean().default(false),
  items: z.array(itemSchema).max(1000),
});

/** A group a removal took out also names the meal plan entries it counted, so that undo does not let the plan add them a second time */
const removedGroupSchema = recipeGroupSchema.extend({ planEntryIds: z.array(idSchema).max(5000).default([]) });

/** What a removal took out of the list; `POST /shopping-list/restore` puts it back */
export const removedSchema = z.object({
  recipes: z.array(removedGroupSchema).max(500),
  /** Items without their recipe group in `recipes`: manual ones and ones of groups that stay */
  items: z.array(itemSchema).max(2000),
});

export const restoreSchema = z.object({ removed: removedSchema });

/** An item as it is stored, and as `removed` and the data export carry it */
export type StoredShoppingItem = z.output<typeof itemSchema>;
export type StoredShoppingGroup = z.output<typeof recipeGroupSchema>;

/** The groups of a list as they are stored (the data export) */
export interface StoredShoppingGroups {
  recipes: StoredShoppingGroup[];
  manual: StoredShoppingItem[];
}

/** The food an item stands for, with its names by language (at least one), so each client shows them in its own (see `namesIn`) */
export interface ShoppingFood {
  id: string;
  aisle: FoodAisle;
  names: ByFoodLanguage<{ name: string; plural: string }>;
}

/** An item as the API answers it: what is stored, and the food the server worked out for it (null for none) */
export type ShoppingItem = StoredShoppingItem & { food: ShoppingFood | null };
export type ShoppingRecipeGroup = Omit<StoredShoppingGroup, "items"> & { items: ShoppingItem[] };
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

/** Case, spacing and a trailing dot do not make two units or names different */
export function normalizeText(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, " ").replace(/\.$/, "");
}

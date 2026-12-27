import { z } from "zod";
import { atLeastOneField } from "./schemaParts";
import { categoryIconIds, tintIds } from "./visuals";

export const categoryNameMaxLength = 40;

/** The share of the day a category's meal may have, in whole percent */
export const mealShareRange = { min: 1, max: 100 } as const;

export const mealSlots = ["breakfast", "lunch", "dinner"] as const;
export type MealSlot = (typeof mealSlots)[number];

const fields = {
  name: z.string().trim().min(1).max(categoryNameMaxLength),
  icon: z.enum(categoryIconIds),
  /** Null for no colour */
  tint: z.enum(tintIds).nullable(),
  /** Whole percent of a person's day one meal of this category is; null for categories that are not a meal (the nutrition card counts them as a main meal) */
  mealShare: z.number().int().min(mealShareRange.min).max(mealShareRange.max).nullable(),
};

export const categoryInputSchema = z.object({ ...fields, icon: fields.icon.default("pot"), tint: fields.tint.default(null), mealShare: fields.mealShare.default(null) });

/** No defaults, so what is not sent stays */
export const categoryPatchSchema = z
  .object(fields)
  .partial()
  .refine(...atLeastOneField);

export type CategoryInput = z.output<typeof categoryInputSchema>;
export type CategoryPatch = z.output<typeof categoryPatchSchema>;

/** Sorted by name */
export interface Category extends CategoryInput {
  id: string;
}

/** Counts only, the admin never sees whose recipes they are */
export interface AdminCategory extends Category {
  /** Including other people's private ones */
  recipeCount: number;
  createdAt: string;
}

export interface DeletedCategory {
  affectedRecipes: number;
}

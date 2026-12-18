import { z } from "zod";
import { categoryIconIds, tintIds } from "./visuals";

export const categoryNameMaxLength = 40;

/** The meal plan's default slots */
export const mealSlots = ["breakfast", "lunch", "dinner"] as const;
export type MealSlot = (typeof mealSlots)[number];

const fields = {
  name: z.string().trim().min(1).max(categoryNameMaxLength),
  icon: z.enum(categoryIconIds),
  /** Null for no colour */
  tint: z.enum(tintIds).nullable(),
};

export const categoryInputSchema = z.object({ ...fields, icon: fields.icon.default("pot"), tint: fields.tint.default(null) });

/** The fields to change; unlike the input it has no defaults, so what is not sent stays */
export const categoryPatchSchema = z
  .object(fields)
  .partial()
  .refine((patch) => Object.keys(patch).length > 0, "Send at least one field");

export type CategoryInput = z.output<typeof categoryInputSchema>;
export type CategoryPatch = z.output<typeof categoryPatchSchema>;

/** `GET /api/v1/categories`, sorted by name */
export interface Category extends CategoryInput {
  id: string;
}

/** `GET /api/v1/admin/categories`: counts only, the admin never sees whose recipes they are */
export interface AdminCategory extends Category {
  /** Recipes using the category, including other people's private ones */
  recipeCount: number;
  createdAt: string;
}

/** Answer of `DELETE /api/v1/admin/categories/:id` */
export interface DeletedCategory {
  /** Recipes that had the category and lost it */
  affectedRecipes: number;
}

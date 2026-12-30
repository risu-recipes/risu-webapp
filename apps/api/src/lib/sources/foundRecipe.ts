import type { PeerRecipe, PeerRecipeEntry } from "@risu/shared/peer";
import type { z } from "zod";
import type { SourcePictures } from "../../db/schema";
import { createHash } from "node:crypto";
import { peerRecipeEntrySchema, peerRecipeSchema } from "@risu/shared/peer";

/** A recipe as read from a source */
export interface FoundRecipe {
  entry: PeerRecipeEntry;
  recipe: PeerRecipe;
  pictures: SourcePictures;
  originalUrl: string | null;
}

export interface FoundRecipes {
  name: string;
  recipes: FoundRecipe[];
}

/** For recipes without a date: older than any with one, so they are never "new" */
export const unknownDate = "2016-01-01T00:00:00.000Z";

/** What the schema takes: step ingredients and the like have defaults */
type RecipeFields = z.input<typeof peerRecipeSchema>;
type Required = "id" | "title" | "language" | "ownerName" | "categories" | "ingredientCategories" | "stepCategories" | "sources" | "createdAt";
type Optional = "description" | "note" | "difficulty" | "prepTime" | "cookingTime" | "amountsTo" | "updatedAt";

interface RecipeParts {
  fields: Pick<RecipeFields, Required> & Partial<Pick<RecipeFields, Optional>>;
  pictures: SourcePictures;
  originalUrl: string | null;
}

const hashOf = (text: string) => createHash("sha256").update(text).digest("hex");

/** Undefined for a recipe that breaks the limits of the app */
export function foundRecipe({ fields, pictures, originalUrl }: RecipeParts): FoundRecipe | undefined {
  const { data: recipe } = peerRecipeSchema.safeParse({
    description: "",
    note: "",
    difficulty: 0,
    prepTime: 0,
    cookingTime: 0,
    updatedAt: fields.createdAt,
    ...fields,
    stars: { average: null, count: 0 },
    hasCover: pictures.cover !== null,
    coverPosition: { x: 50, y: 50 },
    // Browsers keep a picture until this changes
    imageVersion: Number.parseInt(hashOf(JSON.stringify(pictures)).slice(0, 8), 16),
    stepPictureIds: Object.keys(pictures.steps),
  });
  if (!recipe) return undefined;
  const ingredients = recipe.ingredientCategories.flatMap((group) => group.ingredients.map(({ name }) => name));
  // Made from the result, so a better reader refreshes the recipes stored as well
  const version = hashOf(JSON.stringify([recipe, pictures, originalUrl]));
  const { data: entry } = peerRecipeEntrySchema.safeParse({ ...recipe, version, ingredients, copyOf: null });
  return entry && { entry, recipe, pictures, originalUrl };
}

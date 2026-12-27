import type { PicturePosition } from "./image";
import type { Page } from "./page";
import type { RecipeMeta, RecipeOwner, RecipeSummary } from "./recipe";
import { z } from "zod";
import { atLeastOneField, idSchema, maxSearchLength, pageFields } from "./schemaParts";

export const collectionVisibilities = ["private", "household", "public"] as const;
export type CollectionVisibility = (typeof collectionVisibilities)[number];

export const maxCollectionRecipes = 500;
export const maxCollectionNameLength = 80;
export const maxCollectionDescriptionLength = 1000;

const name = z.string().trim().min(1).max(maxCollectionNameLength);
const description = z.string().trim().max(maxCollectionDescriptionLength);

/** Private unless said otherwise */
export const createCollectionSchema = z.strictObject({
  name,
  description: description.default(""),
  visibility: z.enum(collectionVisibilities).default("private"),
});

const uniqueIds = z.array(idSchema).max(maxCollectionRecipes).refine((ids) => new Set(ids).size === ids.length, "Name every recipe once");

/** Removed first, then added at the end, then ordered */
const updateRecipesSchema = z.strictObject({
  add: uniqueIds.default([]),
  remove: uniqueIds.default([]),
  /** Unknown ids are skipped; unnamed entries follow the named ones */
  order: uniqueIds.optional(),
});
export type UpdateCollectionRecipes = z.output<typeof updateRecipesSchema>;

/** Owner only; send only what changes. All or nothing */
export const updateCollectionSchema = z
  .strictObject({ name, description, visibility: z.enum(collectionVisibilities), recipes: updateRecipesSchema })
  .partial()
  .refine(...atLeastOneField);

/** Every recipe id of the collection, in the new order */
export const collectionOrderSchema = z.strictObject({ recipeIds: z.array(idSchema).max(maxCollectionRecipes) });

/** `saved`: others' you saved; `household`: shared by other members; without it all three */
export const collectionSources = ["own", "saved", "household"] as const;
export const collectionListQuerySchema = z.object({ source: z.enum(collectionSources).optional() });

export const maxPublicCollectionsPageSize = 100;

export const publicCollectionsQuerySchema = z.object({
  ownerId: idSchema.optional(),
  q: z.string().trim().max(maxSearchLength).optional(),
  ...pageFields({ size: 24, max: maxPublicCollectionsPageSize }),
});

export interface CollectionSummary {
  id: string;
  name: string;
  description: string;
  visibility: CollectionVisibility;
  owner: RecipeOwner;
  /** Only recipes the viewer can open, so the count leaks nothing */
  recipeCount: number;
  /** Without a cover `coverRecipe` stands in */
  hasCover: boolean;
  /** The part of the cover shown where it is cropped; the centre without a cover */
  coverPosition: PicturePosition;
  /** Changes with the cover picture, to bust caches; 0 without one */
  imageVersion: number;
  /** First recipe with a picture that the viewer can open */
  coverRecipe: Pick<RecipeMeta, "id" | "hasCover" | "coverPosition" | "imageVersion"> | null;
  createdAt: string;
  updatedAt: string;
  saved: boolean;
}

export interface Collection extends CollectionSummary {
  /** In the collection's order, only recipes the viewer can open */
  recipes: RecipeSummary[];
  /** Owner only: entries the owner can no longer open; remove them by id */
  unavailableRecipeIds: string[];
}

/** Saved collection now gone or private; shows only what the viewer saw when saving */
export interface CollectionStub {
  id: string;
  name: string;
  owner: RecipeOwner;
  available: false;
  savedAt: string;
}

/** Newest change first, unavailable ones last */
export type CollectionListItem = CollectionSummary | CollectionStub;
export type CollectionPage = Page<CollectionSummary>;

/** All of the viewer's own collections */
export interface CollectionMembership {
  id: string;
  name: string;
  visibility: CollectionVisibility;
  recipeCount: number;
  contains: boolean;
}

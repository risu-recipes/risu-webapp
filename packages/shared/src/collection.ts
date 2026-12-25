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

/** Body of `POST /api/v1/collections`; collections are private unless said otherwise */
export const createCollectionSchema = z.strictObject({
  name,
  description: description.default(""),
  visibility: z.enum(collectionVisibilities).default("private"),
});

const uniqueIds = z.array(idSchema).max(maxCollectionRecipes).refine((ids) => new Set(ids).size === ids.length, "Name every recipe once");

/** What changes about the recipes of a collection: taken out first, then added at the end, then put in order */
const updateRecipesSchema = z.strictObject({
  add: uniqueIds.default([]),
  remove: uniqueIds.default([]),
  /** Ids that are not in the collection are skipped, and entries it does not name follow after the named ones */
  order: uniqueIds.optional(),
});
export type UpdateCollectionRecipes = z.output<typeof updateRecipesSchema>;

/** Body of `PATCH /api/v1/collections/:id` (owner); send only what changes. All of it is saved, or none */
export const updateCollectionSchema = z
  .strictObject({ name, description, visibility: z.enum(collectionVisibilities), recipes: updateRecipesSchema })
  .partial()
  .refine(...atLeastOneField);

/** Body of `PUT /api/v1/collections/:id/order`: every recipe id of the collection, in the new order */
export const collectionOrderSchema = z.strictObject({ recipeIds: z.array(idSchema).max(maxCollectionRecipes) });

/** Query of `GET /api/v1/collections`: `own` are the viewer's, `saved` the ones of others they saved, `household` the ones other members of their household share with it; without it all three */
export const collectionSources = ["own", "saved", "household"] as const;
export const collectionListQuerySchema = z.object({ source: z.enum(collectionSources).optional() });

export const maxPublicCollectionsPageSize = 100;

/** Query of `GET /api/v1/collections/public`; `ownerId` is for profile pages */
export const publicCollectionsQuerySchema = z.object({
  ownerId: idSchema.optional(),
  /** Part of the name, any case */
  q: z.string().trim().max(maxSearchLength).optional(),
  ...pageFields({ size: 24, max: maxPublicCollectionsPageSize }),
});

export interface CollectionSummary {
  id: string;
  name: string;
  description: string;
  visibility: CollectionVisibility;
  owner: RecipeOwner;
  /** Recipes the viewer can open: others' private ones do not count, so nothing leaks through the number */
  recipeCount: number;
  /** Whether the owner uploaded a cover picture for it (see `collectionCoverUrl`); without one `coverRecipe` stands in */
  hasCover: boolean;
  /** Which part of its own cover shows where it is cropped; the centre without one */
  coverPosition: PicturePosition;
  /** Changes with the cover picture, to bust caches; 0 without one */
  imageVersion: number;
  /** The first recipe with a picture that the viewer can open, for the cover; `imageVersion` busts caches (see `recipeCoverUrl`) */
  coverRecipe: Pick<RecipeMeta, "id" | "hasCover" | "coverPosition" | "imageVersion"> | null;
  /** ISO times */
  createdAt: string;
  updatedAt: string;
  /** Whether the viewer saved this collection (someone else's public one) */
  saved: boolean;
}

/** `GET /api/v1/collections/:id` */
export interface Collection extends CollectionSummary {
  /** In the collection's order, only recipes the viewer can open */
  recipes: RecipeSummary[];
  /** Owner only: entries the owner cannot open anymore (someone else's recipe turned private or was removed). Remove them by id */
  unavailableRecipeIds: string[];
}

/** A saved collection that is gone or private now; no names or recipes beyond what the viewer saw when saving */
export interface CollectionStub {
  id: string;
  name: string;
  owner: RecipeOwner;
  available: false;
  savedAt: string;
}

/** An entry of `GET /api/v1/collections`: the viewer's own and saved ones, newest change first, unavailable ones last */
export type CollectionListItem = CollectionSummary | CollectionStub;
export type CollectionPage = Page<CollectionSummary>;

/** An entry of `GET /api/v1/recipes/:id/collections`, for the "add to collection" sheet: all of the viewer's own collections */
export interface CollectionMembership {
  id: string;
  name: string;
  visibility: CollectionVisibility;
  recipeCount: number;
  contains: boolean;
}

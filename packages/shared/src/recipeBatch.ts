import type { Collection, CollectionMembership } from "./collection";
import type { Recipe } from "./recipe";
import type { ShoppingList } from "./shopping";
import { z } from "zod";
import { maxCollectionNameLength } from "./collection";
import { recipeVisibilities } from "./recipe";
import { idSchema } from "./schemaParts";

/** A whole large library, well below the body limit */
export const maxBatchRecipes = 5000;
/** The undo data of a removal (`removedSchema`) holds no more recipes than this either */
export const maxBatchShopping = 500;
/** Categories, labels or collections per request */
const maxBatchLinks = 100;

const allUnique = (ids: string[]) => new Set(ids).size === ids.length;
const recipeIdsUpTo = (max: number) => z.array(idSchema).min(1).max(max).refine(allUnique, "Name every recipe once");
const recipeIds = recipeIdsUpTo(maxBatchRecipes);

export const batchRecipesSchema = z.strictObject({ recipeIds });

const linkSchema = z.strictObject({ id: idSchema, recipeIds });
const links = z.array(linkSchema).max(maxBatchLinks).default([]);
const changesSomething = [(body: Record<string, unknown[]>) => Object.values(body).some((list) => list.length > 0), "Send at least one change"] as const;

/** Removals go first. `BatchLinksResult` lists real changes, so reversing it is an exact undo. */
export const batchLinksSchema = z.strictObject({ add: links, remove: links }).refine(...changesSomething);

const collectionLinkSchema = z
  .strictObject({
    id: idSchema,
    recipeIds,
    /** Where each recipe goes, as the removal returned it; at the end when left out */
    positions: z.array(z.number().int().min(0)).optional(),
  })
  .refine((link) => link.positions === undefined || link.positions.length === link.recipeIds.length, "Send a position for every recipe");

/** Like `batchLinksSchema`, can also create private collections */
export const batchCollectionsSchema = z
  .strictObject({
    create: z.array(z.strictObject({ name: z.string().trim().min(1).max(maxCollectionNameLength), recipeIds })).max(maxBatchLinks).default([]),
    add: z.array(collectionLinkSchema).max(maxBatchLinks).default([]),
    remove: links,
  })
  .refine(...changesSomething);

/** Recipes keyed by their new visibility */
export const batchVisibilitySchema = z.strictObject({
  changes: z.array(z.strictObject({ visibility: z.enum(recipeVisibilities), recipeIds })).min(1).max(recipeVisibilities.length),
});

export const batchShoppingSchema = z.strictObject({ recipeIds: recipeIdsUpTo(maxBatchShopping) });

export type BatchLink = z.output<typeof linkSchema>;
export type BatchLinks = z.output<typeof batchLinksSchema>;
export type BatchCollections = z.output<typeof batchCollectionsSchema>;
export type BatchVisibility = z.output<typeof batchVisibilitySchema>;

/** Unchanged recipes are left out */
export interface BatchLinksResult {
  added: BatchLink[];
  removed: BatchLink[];
}

export interface BatchCollectionsResult {
  created: Pick<Collection, "id" | "name">[];
  added: BatchLink[];
  removed: (BatchLink & { positions: number[] })[];
}

/** Prior state in request form, so sending it undoes */
export type BatchVisibilityResult = { before: BatchVisibility["changes"] };

export interface BatchDeleteResult {
  /** Own recipes, permanently deleted */
  deleted: number;
  /** Others', only unsaved */
  unsaved: number;
}

export type BatchReadResult = { items: Recipe[] };

/** `GET /api/v1/collections/contents`, own collections */
export type CollectionContents = Pick<CollectionMembership, "id" | "name" | "visibility"> & { recipeIds: string[] };

export const shoppingAddedSchema = z.strictObject({
  /** Recipe groups that were not on the list before */
  groupIds: z.array(idSchema).max(maxBatchShopping),
  /** Lines added to groups that had only some of a recipe's lines */
  itemIds: z.array(idSchema).max(20_000),
});
export type ShoppingAdded = z.output<typeof shoppingAddedSchema>;

export interface BatchShoppingResult {
  list: ShoppingList;
  added: ShoppingAdded;
}

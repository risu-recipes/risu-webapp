import type { Collection, CollectionMembership } from "./collection";
import type { Recipe } from "./recipe";
import type { ShoppingList } from "./shopping";
import { z } from "zod";
import { maxCollectionNameLength } from "./collection";
import { recipeVisibilities } from "./recipe";
import { idSchema } from "./schemaParts";

/** The most recipes one request changes: a whole large library, in a body well below the limit */
export const maxBatchRecipes = 5000;
/** The most recipes put on the shopping list at once; what is taken off it can hold no more either (`removedSchema`) */
export const maxBatchShopping = 500;
/** The most categories, labels or collections one request changes */
const maxBatchLinks = 100;

const allUnique = (ids: string[]) => new Set(ids).size === ids.length;
const recipeIdsUpTo = (max: number) => z.array(idSchema).min(1).max(max).refine(allUnique, "Name every recipe once");
const recipeIds = recipeIdsUpTo(maxBatchRecipes);

/** Body of `POST /api/v1/recipes/batch/read` and `.../delete` */
export const batchRecipesSchema = z.strictObject({ recipeIds });

/** A label, category or collection (`id`), and the recipes it is put on or taken off */
const linkSchema = z.strictObject({ id: idSchema, recipeIds });
const links = z.array(linkSchema).max(maxBatchLinks).default([]);
const changesSomething = [(body: Record<string, unknown[]>) => Object.values(body).some((list) => list.length > 0), "Send at least one change"] as const;

/**
 * Body of `POST /api/v1/recipes/batch/labels` and `.../categories`. What is taken off goes first. The answer says what
 * really changed (`BatchLinksResult`), so sending it back the other way round is an exact undo.
 */
export const batchLinksSchema = z.strictObject({ add: links, remove: links }).refine(...changesSomething);

const collectionLinkSchema = z
  .strictObject({
    id: idSchema,
    recipeIds,
    /** Where each recipe goes, as the answer to taking them out gave it; at the end when left out */
    positions: z.array(z.number().int().min(0)).optional(),
  })
  .refine((link) => link.positions === undefined || link.positions.length === link.recipeIds.length, "Send a position for every recipe");

/** Body of `POST /api/v1/recipes/batch/collections`: like `batchLinksSchema`, and it can start new (private) collections */
export const batchCollectionsSchema = z
  .strictObject({
    create: z.array(z.strictObject({ name: z.string().trim().min(1).max(maxCollectionNameLength), recipeIds })).max(maxBatchLinks).default([]),
    add: z.array(collectionLinkSchema).max(maxBatchLinks).default([]),
    remove: links,
  })
  .refine(...changesSomething);

/** Body of `POST /api/v1/recipes/batch/visibility`: the recipes by who can see them from now on */
export const batchVisibilitySchema = z.strictObject({
  changes: z.array(z.strictObject({ visibility: z.enum(recipeVisibilities), recipeIds })).min(1).max(recipeVisibilities.length),
});

/** Body of `POST /api/v1/shopping-list/recipes/batch` */
export const batchShoppingSchema = z.strictObject({ recipeIds: recipeIdsUpTo(maxBatchShopping) });

export type BatchLink = z.output<typeof linkSchema>;
export type BatchLinks = z.output<typeof batchLinksSchema>;
export type BatchCollections = z.output<typeof batchCollectionsSchema>;
export type BatchVisibility = z.output<typeof batchVisibilitySchema>;

/** What a change of labels or categories really did; recipes that were so already are left out */
export interface BatchLinksResult {
  added: BatchLink[];
  removed: BatchLink[];
}

export interface BatchCollectionsResult {
  created: Pick<Collection, "id" | "name">[];
  added: BatchLink[];
  removed: (BatchLink & { positions: number[] })[];
}

/** What the changed recipes were before, in the form of the request, so sending it is an undo */
export type BatchVisibilityResult = { before: BatchVisibility["changes"] };

export interface BatchDeleteResult {
  /** The viewer's own recipes, gone for good */
  deleted: number;
  /** Other people's, which only left the saved ones */
  unsaved: number;
}

export type BatchReadResult = { items: Recipe[] };

/** An entry of `GET /api/v1/collections/contents`: one of the viewer's own collections with the recipes in it */
export type CollectionContents = Pick<CollectionMembership, "id" | "name" | "visibility"> & { recipeIds: string[] };

/** Body of `POST /api/v1/shopping-list/recipes/batch/undo`: what the batch put on the list */
export const shoppingAddedSchema = z.strictObject({
  /** The groups of recipes that were not on the list */
  groupIds: z.array(idSchema).max(maxBatchShopping),
  /** The lines that groups with only some of a recipe's lines got */
  itemIds: z.array(idSchema).max(20_000),
});
export type ShoppingAdded = z.output<typeof shoppingAddedSchema>;

export interface BatchShoppingResult {
  list: ShoppingList;
  added: ShoppingAdded;
}

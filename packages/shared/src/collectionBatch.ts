import { z } from "zod";
import { collectionVisibilities } from "./collection";
import { idSchema } from "./schemaParts";

/** The most collections one request changes */
export const maxBatchCollections = 1000;

const collectionIds = z
  .array(idSchema)
  .min(1)
  .max(maxBatchCollections)
  .refine((ids) => new Set(ids).size === ids.length, "Name every collection once");

/** Body of `POST /api/v1/collections/batch/delete` */
export const batchCollectionIdsSchema = z.strictObject({ collectionIds });

/** Body of `POST /api/v1/collections/batch/visibility`: the collections by who can see them from now on */
export const batchCollectionVisibilitySchema = z.strictObject({
  changes: z.array(z.strictObject({ visibility: z.enum(collectionVisibilities), collectionIds })).min(1).max(collectionVisibilities.length),
});

export type BatchCollectionVisibility = z.output<typeof batchCollectionVisibilitySchema>;

/** What the changed collections were before, in the form of the request, so sending it is an undo */
export type BatchCollectionVisibilityResult = { before: BatchCollectionVisibility["changes"] };

export interface BatchCollectionDeleteResult {
  /** The viewer's own collections, gone for good */
  deleted: number;
  /** Other people's, which only left the saved ones */
  unsaved: number;
}

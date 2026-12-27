import { z } from "zod";
import { collectionVisibilities } from "./collection";
import { idSchema } from "./schemaParts";

export const maxBatchCollections = 1000;

const collectionIds = z
  .array(idSchema)
  .min(1)
  .max(maxBatchCollections)
  .refine((ids) => new Set(ids).size === ids.length, "Name every collection once");

export const batchCollectionIdsSchema = z.strictObject({ collectionIds });

export const batchCollectionVisibilitySchema = z.strictObject({
  changes: z.array(z.strictObject({ visibility: z.enum(collectionVisibilities), collectionIds })).min(1).max(collectionVisibilities.length),
});

export type BatchCollectionVisibility = z.output<typeof batchCollectionVisibilitySchema>;

/** Previous state in request form, so sending it undoes */
export type BatchCollectionVisibilityResult = { before: BatchCollectionVisibility["changes"] };

export interface BatchCollectionDeleteResult {
  deleted: number;
  /** Other people's, which only left the saved ones */
  unsaved: number;
}

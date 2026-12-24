import { describe, expect, it } from "vitest";
import { batchCollectionIdsSchema, batchCollectionVisibilitySchema, maxBatchCollections } from "./collectionBatch";

const ids = (count: number) => Array.from({ length: count }, (_, index) => `c${index}`);

describe("batch bodies of collections", () => {
  it("take every collection once, up to the limit", () => {
    const isValid = (collectionIds: string[]) => batchCollectionIdsSchema.safeParse({ collectionIds }).success;
    expect(isValid(ids(maxBatchCollections))).toBe(true);
    expect([ids(maxBatchCollections + 1), ["c1", "c1"], []].map(isValid)).toEqual([false, false, false]);
  });

  it("need a visibility that exists", () => {
    const isValid = (visibility: string) => batchCollectionVisibilitySchema.safeParse({ changes: [{ visibility, collectionIds: ["c1"] }] }).success;
    expect([isValid("household"), isValid("friends")]).toEqual([true, false]);
    expect(batchCollectionVisibilitySchema.safeParse({ changes: [] }).success).toBe(false);
  });
});

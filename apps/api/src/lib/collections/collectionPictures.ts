import type { PicturePosition } from "@risu/shared/image";
import type { ServiceCtx } from "../../context";
import { eq } from "drizzle-orm";
import { collections } from "../../db/schema";
import { CodedHttpException } from "../http/errors";
import { processWithThumb } from "../images/processImage";
import { saveForOwner } from "../images/saveForOwner";
import { findCollection, ownedCollection } from "./collectionAccess";
import { touchAndPublish } from "./collectionEvents";

const processed = (upload: Uint8Array) => processWithThumb(upload, "collection-cover", "collection-cover-thumb");

async function store(ctx: ServiceCtx, collectionId: string, [cover, thumb]: Uint8Array[], position?: PicturePosition): Promise<void> {
  await ctx.images.save({ kind: "collection-cover", collectionId }, cover!, "image/webp", position);
  await ctx.images.save({ kind: "collection-cover-thumb", collectionId }, thumb!, "image/webp");
}

export async function saveCollectionCover(ctx: ServiceCtx, collectionId: string, upload: Uint8Array, position?: PicturePosition): Promise<void> {
  await store(ctx, collectionId, await processed(upload), position);
}

/** Shown instead of the first recipe's picture */
export async function setCollectionCover(ctx: ServiceCtx, viewer: { id: string }, id: string, upload: Uint8Array): Promise<void> {
  ownedCollection(ctx, viewer, id);
  const pictures = await processed(upload);
  // The collection may have been deleted during processing; saving then would leave orphans
  ownedCollection(ctx, viewer, id);
  await saveForOwner(() => store(ctx, id, pictures), {
    name: "Collection",
    exists: () => findCollection(ctx.db, id) !== undefined,
    removeImages: () => ctx.images.removeCollectionImages(id),
  });
  touchAndPublish(ctx, id);
}

export function setCollectionCoverPosition(ctx: ServiceCtx, viewer: { id: string }, id: string, position: PicturePosition): void {
  ownedCollection(ctx, viewer, id);
  if (!ctx.images.setPosition({ kind: "collection-cover", collectionId: id }, position)) {
    throw new CodedHttpException(404, "not_found", "The collection has no cover of its own");
  }
  touchAndPublish(ctx, id);
}

/** Back to the first recipe's picture; no-op without a cover */
export async function removeCollectionCover(ctx: ServiceCtx, viewer: { id: string }, id: string): Promise<void> {
  ownedCollection(ctx, viewer, id);
  if (ctx.images.find({ kind: "collection-cover", collectionId: id }) === null) {
    return;
  }
  await ctx.images.removeCollectionImages(id);
  touchAndPublish(ctx, id);
}

/** Removes the files before the account's rows go */
export async function removeCollectionImagesOfUser(ctx: ServiceCtx, userId: string): Promise<void> {
  for (const { id } of ctx.db.select({ id: collections.id }).from(collections).where(eq(collections.ownerId, userId)).all()) {
    await ctx.images.removeCollectionImages(id);
  }
}
